import { parseISO } from "date-fns";
import type { IEvent } from "@/shared/calendar/types";

export interface IExportRow {
  occurrenceName: string;
  occurrenceLabel: string;
  eventName: string;
  category: string;
  classification: string;
  status: string;
  responsible: string;
  startDate: string;
  endDate: string;
}

export const buildExportRows = (events: IEvent[], academicYearStart: number): IExportRow[] => {
  const rows: IExportRow[] = [];

  for (const event of events) {
    if (event.academicYearStart !== academicYearStart) continue;

    for (const occurrence of event.occurrences) {
      rows.push({
        occurrenceName: occurrence.description,
        occurrenceLabel: occurrence.label?.trim() ?? "",
        eventName: event.name,
        category: event.category,
        classification: event.classification,
        status: event.status,
        responsible: event.responsible,
        startDate: occurrence.startDate,
        endDate: occurrence.endDate,
      });
    }
  }

  return rows.sort(
    (a, b) => parseISO(a.startDate).getTime() - parseISO(b.startDate).getTime(),
  );
};
