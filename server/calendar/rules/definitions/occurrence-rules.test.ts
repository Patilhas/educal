import { describe, expect, it } from "vitest";
import { occurrenceNoOverlapRule } from "./occurrence-no-overlap.rule";
import { occurrenceMinGapRule } from "./occurrence-min-gap.rule";
import { makeContext, makeEvent, makeOccurrence } from "./__fixtures__/builders";
import type { IOccurrenceConstraint } from "@/shared/calendar/rules/types";

const occ = (id: string, label: string, start: string, end: string) =>
  makeOccurrence({ id, label, startDate: start, endDate: end });

const A = () =>
  makeEvent({ id: 1, name: "A", occurrences: [
    occ("a1", "Prova", "2026-01-12T09:00:00.000Z", "2026-01-12T11:00:00.000Z"),
    occ("a2", "Aula", "2026-01-12T09:00:00.000Z", "2026-01-12T11:00:00.000Z"),
  ] });
const B = (start = "2026-01-12T10:00:00.000Z", end = "2026-01-12T12:00:00.000Z") =>
  makeEvent({ id: 2, name: "B", occurrences: [occ("b1", "Teste", start, end)] });

const run = (
  rule: typeof occurrenceNoOverlapRule,
  ev: ReturnType<typeof makeEvent>,
  all: ReturnType<typeof makeEvent>[],
  constraints: IOccurrenceConstraint[],
) =>
  ev.occurrences.flatMap((o) =>
    rule.validate(ev, o, { constraints }, makeContext({ allEvents: all })),
  );

describe("occurrenceNoOverlap", () => {
  it("warns when the chosen occurrence overlaps a target in another event", () => {
    const a = A(); const b = B();
    const v = run(occurrenceNoOverlapRule, a, [a, b], [{ occurrenceId: "a1", targets: [{ occurrenceId: "b1" }] }]);
    expect(v).toHaveLength(1);
    expect(v[0].messageParams).toMatchObject({ label: "Prova", otherLabel: "Teste", eventName: "B" });
  });

  it("works for a target in the same event and ignores other occurrences", () => {
    const a = A(); const b = B();
    const v = run(occurrenceNoOverlapRule, a, [a, b], [{ occurrenceId: "a1", targets: [{ occurrenceId: "a2" }] }]);
    expect(v).toHaveLength(1);
    expect(v[0].messageParams?.otherLabel).toBe("Aula");
  });

  it("does not warn when there is no overlap or the target is missing", () => {
    const a = A(); const b = B("2026-01-20T10:00:00.000Z", "2026-01-20T12:00:00.000Z");
    expect(run(occurrenceNoOverlapRule, a, [a, b], [{ occurrenceId: "a1", targets: [{ occurrenceId: "b1" }, { occurrenceId: "gone" }] }])).toEqual([]);
  });

  it("reports a mutual same-event constraint once", () => {
    const a = A();
    const v = run(occurrenceNoOverlapRule, a, [a], [
      { occurrenceId: "a1", targets: [{ occurrenceId: "a2" }] },
      { occurrenceId: "a2", targets: [{ occurrenceId: "a1" }] },
    ]);
    expect(v).toHaveLength(1);
  });
});

describe("occurrenceMinGap", () => {
  it("warns when the working-day gap is below that target's minimum", () => {
    const a = A(); // a1 ends Mon 12 Jan
    const b = B("2026-01-13T09:00:00.000Z", "2026-01-13T11:00:00.000Z"); // Tue
    const v = run(occurrenceMinGapRule, a, [a, b], [{ occurrenceId: "a1", targets: [{ occurrenceId: "b1", minWorkingDays: 2 }] }]);
    expect(v).toHaveLength(1);
    expect(v[0].messageParams).toMatchObject({ required: "2", actual: "0", eventName: "B" });
  });

  it("passes with enough working days and treats overlap as zero", () => {
    const a = A();
    const far = B("2026-01-19T09:00:00.000Z", "2026-01-19T11:00:00.000Z");
    expect(run(occurrenceMinGapRule, a, [a, far], [{ occurrenceId: "a1", targets: [{ occurrenceId: "b1", minWorkingDays: 2 }] }])).toEqual([]);
    const near = B();
    const v = run(occurrenceMinGapRule, a, [a, near], [{ occurrenceId: "a1", targets: [{ occurrenceId: "b1", minWorkingDays: 1 }] }]);
    expect(v[0].messageParams?.actual).toBe("0");
  });
});
