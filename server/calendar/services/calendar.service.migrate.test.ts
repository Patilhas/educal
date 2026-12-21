import { describe, it, expect, vi, beforeEach } from "vitest";
import type { IEvent, IEventRule } from "@/shared/calendar/types";

const { state } = vi.hoisted(() => ({
  state: { events: [] as IEvent[], inserted: [] as IEvent[] },
}));

vi.mock("@/server/calendar/data/calendar.data", () => ({
  calendarData: {
    listEvents: async () => [...state.events, ...state.inserted],
    listVacations: async () => [],
    upsertVacation: async () => undefined,
    insertEventIntoAcademicYear: async (event: IEvent) => {
      const saved = { ...event, id: 1000 + state.inserted.length };
      state.inserted.push(saved);
      return saved;
    },
  },
}));

import { CalendarService } from "@/server/calendar/services/calendar.service";
import type { IRequestWithAuth } from "@/server/auth/session";

const user: IEvent["user"] = { id: "u1", name: "Ana", picturePath: null, role: "editor" };
const request = {} as IRequestWithAuth;

const makeEvent = (
  id: number,
  name: string,
  year: number,
  occurrences: { id: string; label: string; date: string }[],
  rules: IEventRule[] = [],
): IEvent => ({
  id,
  name,
  objective: "o",
  category: "TFM",
  classification: "PLANEAMENTO",
  status: "POR_FAZER",
  responsible: "DIRECAO",
  academicYearStart: year,
  rules,
  occurrences: occurrences.map((o) => ({
    id: o.id,
    description: `desc ${o.label}`,
    label: o.label,
    startDate: `${o.date}T10:00:00.000Z`,
    endDate: `${o.date}T11:00:00.000Z`,
  })),
  user,
});

const noOverlap = (source: string, target: string): IEventRule => ({
  type: "occurrenceNoOverlap",
  config: { constraints: [{ occurrenceId: source, targets: [{ occurrenceId: target }] }] },
});

const constraintOf = (event: IEvent) =>
  (event.rules[0].config as { constraints: { occurrenceId: string; targets: { occurrenceId: string }[] }[] })
    .constraints[0];

describe("CalendarService.migrateAcademicYear and occurrence rules", () => {
  beforeEach(() => {
    state.events = [];
    state.inserted = [];
  });

  it("points rules of two migrated events at each other's new occurrences", async () => {
    state.events = [
      makeEvent(1, "A", 2025, [{ id: "a1", label: "LA", date: "2025-09-15" }], [noOverlap("a1", "b1")]),
      makeEvent(2, "B", 2025, [{ id: "b1", label: "LB", date: "2025-09-15" }], [noOverlap("b1", "a1")]),
    ];

    await new CalendarService().migrateAcademicYear(request, 2025);

    const [a, b] = state.inserted;
    expect(constraintOf(a)).toEqual({ occurrenceId: a.occurrences[0].id, targets: [{ occurrenceId: b.occurrences[0].id }] });
    expect(constraintOf(b)).toEqual({ occurrenceId: b.occurrences[0].id, targets: [{ occurrenceId: a.occurrences[0].id }] });
    expect(a.occurrences[0].id).not.toBe("a1");
  });

  it("points a copied event's rule at the existing occurrence when the target event was skipped as identical", async () => {
    state.events = [
      makeEvent(1, "A", 2025, [{ id: "a1", label: "LA", date: "2025-09-15" }], [noOverlap("a1", "b1")]),
      makeEvent(2, "B", 2025, [{ id: "b1", label: "LB", date: "2025-09-15" }]),
      // B already exists, identical, in the target year
      makeEvent(3, "B", 2026, [{ id: "existing-b1", label: "LB", date: "2026-09-15" }]),
    ];

    const result = await new CalendarService().migrateAcademicYear(request, 2025);

    expect(result.createdEvents).toBe(1);
    expect(result.skippedEvents).toBe(1);
    const [a] = state.inserted;
    expect(a.name).toBe("A");
    expect(constraintOf(a).targets).toEqual([{ occurrenceId: "existing-b1" }]);
    expect(constraintOf(a).occurrenceId).toBe(a.occurrences[0].id);
  });

  it("treats a different label as a different event (not skipped)", async () => {
    state.events = [
      makeEvent(1, "B", 2025, [{ id: "b1", label: "NOVA", date: "2025-09-15" }]),
      makeEvent(3, "B", 2026, [{ id: "existing-b1", label: "ANTIGA", date: "2026-09-15" }]),
    ];

    const result = await new CalendarService().migrateAcademicYear(request, 2025);

    expect(result.createdEvents).toBe(1);
    expect(result.skippedEvents).toBe(0);
  });
});
