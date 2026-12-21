import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/calendar/data/calendar.data", () => ({ calendarData: {} }));

import { occurrenceConstraintsConfigSchema as schema } from "@/server/calendar/schemas";

const ok = (config: unknown) => schema.safeParse(config).success;

describe("occurrenceConstraintsConfigSchema", () => {
  it("accepts a valid config with and without minWorkingDays", () => {
    expect(ok({ constraints: [] })).toBe(true);
    expect(ok({ constraints: [{ occurrenceId: "a", targets: [{ occurrenceId: "b", minWorkingDays: 3 }, { occurrenceId: "c" }] }] })).toBe(true);
  });

  it("rejects null entries and wrong shapes", () => {
    expect(ok({ constraints: [null] })).toBe(false);
    expect(ok({ constraints: [{ occurrenceId: "a", targets: [null] }] })).toBe(false);
    expect(ok({ constraints: "oops" })).toBe(false);
    expect(ok({})).toBe(false);
    expect(ok({ constraints: [{ occurrenceId: "", targets: [] }] })).toBe(false);
  });

  it("rejects invalid minWorkingDays", () => {
    const withDays = (minWorkingDays: unknown) => ({ constraints: [{ occurrenceId: "a", targets: [{ occurrenceId: "b", minWorkingDays }] }] });
    for (const bad of [0, -1, 1.5, "3", 366, 1e9]) expect(ok(withDays(bad))).toBe(false);
  });

  it("caps the number of constraints and targets", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ occurrenceId: `t${i}` }));
    expect(ok({ constraints: [{ occurrenceId: "a", targets: many(101) }] })).toBe(false);
    expect(ok({ constraints: Array.from({ length: 101 }, (_, i) => ({ occurrenceId: `s${i}`, targets: [] })) })).toBe(false);
  });
});
