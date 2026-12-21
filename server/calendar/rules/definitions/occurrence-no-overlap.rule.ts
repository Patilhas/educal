import { parseISO, areIntervalsOverlapping } from "date-fns";
import type { IRuleDefinition, IRuleViolation, IRuleValidationContext } from "../types";
import type { IEvent, IOccurrence } from "@/shared/calendar/types";
import { labelOf, resolveTargets, shouldReport } from "@/server/calendar/rules/utils/occurrence-constraints";

export const occurrenceNoOverlapRule: IRuleDefinition = {
  id: "occurrenceNoOverlap",
  fields: [{ id: "constraints", type: "occurrence-constraints", defaultValue: [] }],
  translations: {
    pt: {
      label: "Sem sobreposição entre ocorrências",
      fields: { constraints: "Ocorrências que não podem sobrepor-se" },
      fieldLabels: { span: "Datas" },
      messages: {
        overlapsWithOccurrence:
          'A ocorrência "{label}" sobrepõe-se a "{otherLabel}" do evento "{eventName}"',
      },
    },
  },
  validate(
    event: IEvent,
    occurrence: IOccurrence,
    config: Record<string, unknown>,
    context: IRuleValidationContext,
  ): IRuleViolation[] {
    const own = { start: parseISO(occurrence.startDate), end: parseISO(occurrence.endDate) };
    const violations: IRuleViolation[] = [];

    for (const target of resolveTargets(config, event, occurrence, context.allEvents)) {
      if (!shouldReport(occurrence, target)) continue;
      if (!areIntervalsOverlapping(own, { start: target.start, end: target.end }, { inclusive: true })) {
        continue;
      }
      violations.push({
        fieldLabelKey: "span",
        date: occurrence.startDate,
        messageKey: "overlapsWithOccurrence",
        messageParams: {
          label: labelOf(occurrence),
          otherLabel: labelOf(target.occurrence),
          eventName: target.event.name,
        },
      });
    }

    return violations;
  },
};
