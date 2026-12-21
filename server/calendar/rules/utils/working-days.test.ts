import { describe, it, expect } from "vitest";
import {
  countWorkingDaysBetween,
  countWorkingDaysBetweenDays,
  countWorkingDaysInclusive,
} from "./working-days";

describe("countWorkingDaysBetween", () => {
  it("counts working days strictly between two weekdays with no weekend/holiday", () => {
    const from = new Date("2026-01-05T00:00:00.000Z"); // Monday
    const to = new Date("2026-01-09T00:00:00.000Z"); // Friday
    expect(countWorkingDaysBetween(from, to)).toBe(3); // Tue, Wed, Thu
  });

  it("excludes weekend-only days from the count", () => {
    const from = new Date("2026-01-09T00:00:00.000Z"); // Friday
    const to = new Date("2026-01-12T00:00:00.000Z"); // Monday
    expect(countWorkingDaysBetween(from, to)).toBe(0); // Sat, Sun only
  });

  it("excludes a holiday-and-weekend span from the count", () => {
    const from = new Date("2026-12-23T00:00:00.000Z"); // Wednesday
    const to = new Date("2026-12-28T00:00:00.000Z"); // Monday
    // Thu 24th is "Noite de Natal" (observance), Fri 25th is "Natal" (public
    // holiday), Sat/Sun are weekend — every day strictly between is excluded.
    expect(countWorkingDaysBetween(from, to)).toBe(0);
  });

  it("returns 0 when from equals to", () => {
    const date = new Date("2026-01-05T00:00:00.000Z");
    expect(countWorkingDaysBetween(date, date)).toBe(0);
  });

  it("returns 0 when from is after to", () => {
    const from = new Date("2026-01-12T00:00:00.000Z");
    const to = new Date("2026-01-05T00:00:00.000Z");
    expect(countWorkingDaysBetween(from, to)).toBe(0);
  });
});

describe("countWorkingDaysInclusive", () => {
  it("counts working days inclusive of both endpoints with no weekend/holiday", () => {
    const start = new Date("2026-01-05T00:00:00.000Z"); // Monday
    const end = new Date("2026-01-09T00:00:00.000Z"); // Friday
    expect(countWorkingDaysInclusive(start, end)).toBe(5);
  });

  it("excludes weekend days but counts the weekday endpoints", () => {
    const start = new Date("2026-01-09T00:00:00.000Z"); // Friday
    const end = new Date("2026-01-12T00:00:00.000Z"); // Monday
    expect(countWorkingDaysInclusive(start, end)).toBe(2);
  });

  it("excludes a holiday-and-weekend span but counts the weekday endpoints", () => {
    const start = new Date("2026-12-23T00:00:00.000Z"); // Wednesday
    const end = new Date("2026-12-28T00:00:00.000Z"); // Monday
    expect(countWorkingDaysInclusive(start, end)).toBe(2); // only Dec 23 and Dec 28 count
  });

  it("returns 0 when start is after end", () => {
    const start = new Date("2026-01-12T00:00:00.000Z");
    const end = new Date("2026-01-05T00:00:00.000Z");
    expect(countWorkingDaysInclusive(start, end)).toBe(0);
  });
});

describe("countWorkingDaysBetweenDays", () => {
  it("ignores the time of day", () => {
    const from = new Date("2026-01-12T10:00:00.000Z"); // Monday
    expect(countWorkingDaysBetweenDays(from, new Date("2026-01-13T08:00:00.000Z"))).toBe(0);
    expect(countWorkingDaysBetweenDays(from, new Date("2026-01-13T23:00:00.000Z"))).toBe(0);
    expect(countWorkingDaysBetweenDays(from, new Date("2026-01-14T00:30:00.000Z"))).toBe(1);
  });

  it("skips weekends and holidays", () => {
    expect(countWorkingDaysBetweenDays(new Date("2026-01-09T12:00:00.000Z"), new Date("2026-01-12T12:00:00.000Z"))).toBe(0); // Fri -> Mon
    expect(countWorkingDaysBetweenDays(new Date("2026-12-23T12:00:00.000Z"), new Date("2026-12-28T12:00:00.000Z"))).toBe(0);
  });

  it("returns 0 for the same day or reversed dates", () => {
    const d = new Date("2026-01-12T10:00:00.000Z");
    expect(countWorkingDaysBetweenDays(d, new Date("2026-01-12T18:00:00.000Z"))).toBe(0);
    expect(countWorkingDaysBetweenDays(new Date("2026-02-01T00:00:00.000Z"), d)).toBe(0);
  });
});

describe("bounded loops", () => {
  const far = new Date("2999-01-01T00:00:00.000Z");
  const now = new Date("2026-01-01T00:00:00.000Z");

  it("finish quickly for dates centuries apart and still exceed any realistic minimum", () => {
    const started = Date.now();
    expect(countWorkingDaysBetween(now, far)).toBeGreaterThan(365);
    expect(countWorkingDaysBetweenDays(now, far)).toBeGreaterThan(365);
    expect(countWorkingDaysInclusive(now, far)).toBeGreaterThan(365);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});
