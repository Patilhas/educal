import { parseISO } from "date-fns";
import type { IRuleDefinition, IRuleViolation, IRuleValidationContext } from "../types";
import type { IEvent, IOccurrence } from "@/shared/calendar/types";
import { countWorkingDaysBetweenDays } from "@/server/calendar/rules/utils/working-days";
import { labelOf, resolveTargets, shouldReport } from "@/server/calendar/rules/utils/occurrence-constraints";

export const occurrenceMinGapRule: IRuleDefinition = {
  id: "occurrenceMinGap",
  fields: [{ id: "constraints", type: "occurrence-gap-constraints", defaultValue: [] }],
  translations: {
    pt: {
      label: "Intervalo mínimo entre ocorrências",
      fields: { constraints: "Ocorrências e intervalos mínimos" },
      fieldLabels: { gap: "Intervalo" },
      messages: {
        insufficientOccurrenceGap:
          'Intervalo insuficiente entre "{label}" e "{otherLabel}" do evento "{eventName}": necessário {required} dia(s) útil(eis), encontrado(s) {actual}',
      },
    },
  },
  validate(
    event: IEvent,
    occurrence: IOccurrence,
    config: Record<string, unknown>,
    context: IRuleValidationContext,
  ): IRuleViolation[] {
    const ownStart = parseISO(occurrence.startDate);
    const ownEnd = parseISO(occurrence.endDate);
    const violations: IRuleViolation[] = [];

    for (const target of resolveTargets(config, event, occurrence, context.allEvents)) {
      const required = target.minWorkingDays ?? 0;
      if (required <= 0 || !shouldReport(occurrence, target)) continue;

      let gap: number;
      if (target.start > ownEnd) gap = countWorkingDaysBetweenDays(ownEnd, target.start);
      else if (ownStart > target.end) gap = countWorkingDaysBetweenDays(target.end, ownStart);
      else gap = 0; // overlapping

      if (gap >= required) continue;
      violations.push({
        fieldLabelKey: "gap",
        date: occurrence.endDate,
        messageKey: "insufficientOccurrenceGap",
        messageParams: {
          label: labelOf(occurrence),
          otherLabel: labelOf(target.occurrence),
          eventName: target.event.name,
          required: String(required),
          actual: String(gap),
        },
      });
    }

    return violations;
  },
};
