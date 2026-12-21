import { addDays, isWeekend } from "date-fns";
import Holidays from "date-holidays";

const hd = new Holidays("PT");

/**
 * Upper bound for the day-by-day loops below. Dates come from users, so a range of centuries
 * must not freeze the server. Callers compare the result with small minimums (<= 365 days), and
 * 1000 calendar days always contain far more working days than that.
 */
const MAX_SPAN_DAYS = 1000;

function isWorkingDay(date: Date): boolean {
  return !isWeekend(date) && !hd.isHoliday(date);
}

const lisbonDayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Lisbon",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** UTC midnight of the calendar day (in Lisbon) that contains `date`. */
function lisbonDayStart(date: Date): number {
  const [y, m, d] = lisbonDayFormat.format(date).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Working days on the calendar days strictly between the day of `from` and the day of `to`
 * (Europe/Lisbon). Unlike `countWorkingDaysBetween` it ignores the time of day: the same two
 * days always give the same answer.
 */
export function countWorkingDaysBetweenDays(from: Date, to: Date): number {
  const DAY = 86_400_000;
  const end = lisbonDayStart(to);
  let count = 0;
  let steps = 0;
  for (let t = lisbonDayStart(from) + DAY; t < end && steps < MAX_SPAN_DAYS; t += DAY, steps++) {
    const noon = new Date(t + DAY / 2);
    const weekday = noon.getUTCDay();
    if (weekday === 0 || weekday === 6 || hd.isHoliday(noon)) continue;
    count++;
  }
  return count;
}

/** Counts working days strictly between `from` and `to` (both exclusive). */
export function countWorkingDaysBetween(from: Date, to: Date): number {
  if (from >= to) return 0;
  let count = 0;
  let cursor = addDays(from, 1);
  for (let steps = 0; cursor < to && steps < MAX_SPAN_DAYS; steps++) {
    if (isWorkingDay(cursor)) count++;
    cursor = addDays(cursor, 1);
  }
  return count;
}

/** Counts working days from `start` to `end` (both inclusive). */
export function countWorkingDaysInclusive(start: Date, end: Date): number {
  if (start > end) return 0;
  let count = 0;
  let cursor = new Date(start);
  for (let steps = 0; cursor <= end && steps < MAX_SPAN_DAYS; steps++) {
    if (isWorkingDay(cursor)) count++;
    cursor = addDays(cursor, 1);
  }
  return count;
}
