import { describe, expect, it } from "vitest";
import { filterCalendarEvents, getEffectiveEventIds, getOccurrenceTitle } from "./helpers";
import type { IEvent } from "@/shared/calendar/types";

describe("getOccurrenceTitle", () => {
  const event = { name: "Evento" };

  it("prefers the label over the description", () => {
    expect(getOccurrenceTitle(event, { label: "Prova", description: "Descrição longa" })).toBe("Prova - Evento");
  });

  it("falls back to the description when the label is missing or blank", () => {
    expect(getOccurrenceTitle(event, { description: "Descrição" })).toBe("Descrição - Evento");
    expect(getOccurrenceTitle(event, { label: "   ", description: "Descrição" })).toBe("Descrição - Evento");
  });

  it("falls back to the event name when both are empty", () => {
    expect(getOccurrenceTitle(event, { label: "", description: "" })).toBe("Evento");
  });
});

describe("filterCalendarEvents", () => {
  const ev = (id: number, over: Partial<IEvent> = {}) =>
    ({ id, academicYearStart: 2026, category: "A", user: { id: "u1" }, ...over }) as IEvent;
  const events = [ev(1), ev(2, { category: "B" }), ev(3, { user: { id: "u2" } as IEvent["user"] }), ev(4, { academicYearStart: 2025 })];
  const base = { categories: [], userId: "all" as const, academicYearStart: 2026, eventIds: [] as number[] };
  const ids = (list: IEvent[]) => list.map((e) => e.id);

  it("only keeps the selected academic year when no other filter is set", () => {
    expect(ids(filterCalendarEvents(events, base))).toEqual([1, 2, 3]);
  });

  it("restricts to the selected events and combines with the other filters", () => {
    expect(ids(filterCalendarEvents(events, { ...base, eventIds: [1, 3] }))).toEqual([1, 3]);
    expect(ids(filterCalendarEvents(events, { ...base, eventIds: [1, 3], userId: "u2" }))).toEqual([3]);
    expect(ids(filterCalendarEvents(events, { ...base, eventIds: [2], categories: ["A"] }))).toEqual([]);
  });

  it("ignores selected events that belong to another academic year", () => {
    expect(ids(filterCalendarEvents(events, { ...base, eventIds: [4] }))).toEqual([]);
  });
});

describe("getEffectiveEventIds", () => {
  const events = [
    { id: 1, academicYearStart: 2026 },
    { id: 2, academicYearStart: 2026 },
    { id: 3, academicYearStart: 2027 },
  ];

  it("keeps ids that exist in the current academic year", () => {
    expect(getEffectiveEventIds([1, 2], events, 2026)).toEqual([1, 2]);
  });

  it("drops ids of deleted events", () => {
    expect(getEffectiveEventIds([1, 99], events, 2026)).toEqual([1]);
  });

  it("drops ids of events that moved to another academic year", () => {
    expect(getEffectiveEventIds([1, 3], events, 2026)).toEqual([1]);
  });

  it("becomes empty (no filter) when every selected event is gone", () => {
    expect(getEffectiveEventIds([99], events, 2026)).toEqual([]);
  });
});
