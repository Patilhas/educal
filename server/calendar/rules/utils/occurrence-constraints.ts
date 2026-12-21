import { parseISO } from "date-fns";
import type { IEvent, IEventRule, IOccurrence } from "@/shared/calendar/types";
import { isOccurrenceConstraintRule } from "@/shared/calendar/rules/occurrence-constraints";
import type {
  IOccurrenceConstraint,
  IOccurrenceConstraintTarget,
} from "@/shared/calendar/rules/types";

export interface IResolvedTarget {
  event: IEvent;
  occurrence: IOccurrence;
  start: Date;
  end: Date;
  minWorkingDays?: number;
  /** True when the target occurrence has its own constraint pointing back. */
  mutual: boolean;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

// Stored configs may be malformed (older data or hand-made requests): skip what is not usable.
function getConstraints(config: Record<string, unknown>): IOccurrenceConstraint[] {
  const list = (config as { constraints?: unknown }).constraints;
  return Array.isArray(list)
    ? list.filter((c): c is IOccurrenceConstraint => isObject(c) && typeof c.occurrenceId === "string")
    : [];
}

function targetsOf(constraint: IOccurrenceConstraint): IOccurrenceConstraintTarget[] {
  return Array.isArray(constraint.targets)
    ? constraint.targets.filter(
        (t): t is IOccurrenceConstraintTarget => isObject(t) && typeof t.occurrenceId === "string",
      )
    : [];
}

/**
 * Targets that `occurrence` must keep away from, according to the rule config.
 * Occurrences that no longer exist (deleted) are skipped; those of any academic year are resolved.
 */
export function resolveTargets(
  config: Record<string, unknown>,
  event: IEvent,
  occurrence: IOccurrence,
  allEvents: IEvent[],
): IResolvedTarget[] {
  const constraints = getConstraints(config);
  const events = [event, ...allEvents.filter((e) => e.id !== event.id)];
  const result: IResolvedTarget[] = [];

  for (const constraint of constraints) {
    if (constraint.occurrenceId !== occurrence.id) continue;
    for (const target of targetsOf(constraint)) {
      if (target.occurrenceId === occurrence.id) continue;
      for (const candidateEvent of events) {
        const found = candidateEvent.occurrences.find((o) => o.id === target.occurrenceId);
        if (!found) continue;
        const reverse =
          candidateEvent.id === event.id
            ? constraints
                .filter((c) => c.occurrenceId === found.id)
                .flatMap(targetsOf)
                .find((t) => t.occurrenceId === occurrence.id)
            : undefined;
        const mutual = !!reverse;
        // A pair that constrains each other is reported once (by the earlier occurrence),
        // so that report must use the stricter of the two minimums.
        const minWorkingDays =
          target.minWorkingDays === undefined && reverse?.minWorkingDays === undefined
            ? undefined
            : Math.max(target.minWorkingDays ?? 0, reverse?.minWorkingDays ?? 0);
        result.push({
          event: candidateEvent,
          occurrence: found,
          start: parseISO(found.startDate),
          end: parseISO(found.endDate),
          minWorkingDays,
          mutual,
        });
        break;
      }
    }
  }
  return result;
}

/** A mutual same-event constraint is reported once, by the earlier occurrence. */
export function shouldReport(occurrence: IOccurrence, target: IResolvedTarget): boolean {
  if (!target.mutual) return true;
  const a = new Date(occurrence.startDate).getTime();
  const b = target.start.getTime();
  if (a !== b) return a < b;
  return occurrence.id < target.occurrence.id;
}

export function labelOf(occurrence: IOccurrence): string {
  return occurrence.label?.trim() || occurrence.description?.trim() || "";
}

/**
 * Rewrites occurrence ids inside occurrence-constraint rules (used when an event
 * is cloned into another academic year and its occurrences get new ids).
 * Ids not present in `idMap` (occurrences of other events) are left untouched.
 */
export function remapOccurrenceConstraintRules(
  rules: IEventRule[],
  idMap: Map<string, string>,
): IEventRule[] {
  const remap = (id: string) => idMap.get(id) ?? id;
  return rules.map((rule) => {
    if (
      !isOccurrenceConstraintRule(rule.type) ||
      !Array.isArray((rule.config as { constraints?: unknown }).constraints)
    ) {
      return structuredClone(rule);
    }
    return {
      ...rule,
      config: {
        ...rule.config,
        constraints: getConstraints(rule.config).map((c) => ({
          ...c,
          occurrenceId: remap(c.occurrenceId),
          targets: targetsOf(c).map((t) => ({ ...t, occurrenceId: remap(t.occurrenceId) })),
        })),
      },
    };
  });
}
