import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/calendar/data/calendar.data", () => ({ calendarData: {} }));

import { occurrencePayloadSchema } from "@/server/calendar/schemas";

const base = { id: "o1", description: "d", startDate: "2026-09-01T09:00:00.000Z", endDate: "2026-09-01T10:00:00.000Z" };
const ok = (patch: object) => occurrencePayloadSchema.safeParse({ ...base, ...patch }).success;

describe("occurrence date bounds", () => {
  it("accepts normal dates", () => {
    expect(ok({})).toBe(true);
  });

  it("rejects years outside 2000-2100 (they would make rule loops run for ages)", () => {
    expect(ok({ startDate: "1999-12-31T00:00:00.000Z", endDate: "2026-01-01T00:00:00.000Z" })).toBe(false);
    expect(ok({ startDate: "2026-01-01T00:00:00.000Z", endDate: "3000-01-01T00:00:00.000Z" })).toBe(false);
    expect(ok({ startDate: "2026-01-01T00:00:00.000Z", endDate: "9999-12-31T00:00:00.000Z" })).toBe(false);
  });

  it("rejects an occurrence longer than 5 years but accepts a long one inside the limit", () => {
    expect(ok({ startDate: "2026-01-01T00:00:00.000Z", endDate: "2033-01-01T00:00:00.000Z" })).toBe(false);
    expect(ok({ startDate: "2026-01-01T00:00:00.000Z", endDate: "2029-01-01T00:00:00.000Z" })).toBe(true);
  });
});
