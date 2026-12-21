import type { IEventRule } from "@/shared/calendar/types";
import type { IOccurrenceConstraint } from "@/shared/calendar/rules/types";

/** Rule ids whose config is `{ constraints: IOccurrenceConstraint[] }`. */
export const OCCURRENCE_CONSTRAINT_RULE_IDS: ReadonlySet<string> = new Set([
  "occurrenceNoOverlap",
  "occurrenceMinGap",
]);

export const isOccurrenceConstraintRule = (ruleType: string) =>
  OCCURRENCE_CONSTRAINT_RULE_IDS.has(ruleType);

/**
 * Drops what cannot mean anything: rows without a source or without targets,
 * targets equal to their own source, and repeated targets.
 */
export function sanitizeOccurrenceConstraints(
  constraints: IOccurrenceConstraint[],
): IOccurrenceConstraint[] {
  const seenSources = new Set<string>();
  const result: IOccurrenceConstraint[] = [];
  for (const constraint of constraints) {
    if (!constraint.occurrenceId || seenSources.has(constraint.occurrenceId)) continue;
    const seenTargets = new Set<string>();
    const targets = constraint.targets.filter((target) => {
      if (!target.occurrenceId) return false;
      if (target.occurrenceId === constraint.occurrenceId) return false;
      if (seenTargets.has(target.occurrenceId)) return false;
      seenTargets.add(target.occurrenceId);
      return true;
    });
    if (targets.length === 0) continue;
    seenSources.add(constraint.occurrenceId);
    result.push({ ...constraint, targets });
  }
  return result;
}

/** Applies `sanitizeOccurrenceConstraints` to every occurrence-constraint rule. */
export function sanitizeOccurrenceConstraintRules(rules: IEventRule[]): IEventRule[] {
  return rules.map((rule) => {
    if (!isOccurrenceConstraintRule(rule.type)) return rule;
    const list = (rule.config as { constraints?: IOccurrenceConstraint[] }).constraints;
    return {
      ...rule,
      config: { ...rule.config, constraints: sanitizeOccurrenceConstraints(Array.isArray(list) ? list : []) },
    };
  });
}
