import { describe, it, expect } from "vitest";
import {
  sanitizeOccurrenceConstraints,
  sanitizeOccurrenceConstraintRules,
} from "@/shared/calendar/rules/occurrence-constraints";

describe("sanitizeOccurrenceConstraints", () => {
  it("drops blank rows, rows without targets and repeated sources", () => {
    const result = sanitizeOccurrenceConstraints([
      { occurrenceId: "", targets: [] },
      { occurrenceId: "a", targets: [] },
      { occurrenceId: "b", targets: [{ occurrenceId: "c" }] },
      { occurrenceId: "b", targets: [{ occurrenceId: "d" }] },
    ]);
    expect(result).toEqual([{ occurrenceId: "b", targets: [{ occurrenceId: "c" }] }]);
  });

  it("removes self-targets, blank targets and duplicate targets", () => {
    const result = sanitizeOccurrenceConstraints([
      {
        occurrenceId: "a",
        targets: [
          { occurrenceId: "a" },
          { occurrenceId: "" },
          { occurrenceId: "b", minWorkingDays: 2 },
          { occurrenceId: "b", minWorkingDays: 5 },
        ],
      },
    ]);
    expect(result).toEqual([{ occurrenceId: "a", targets: [{ occurrenceId: "b", minWorkingDays: 2 }] }]);
  });

  it("drops a row whose only target was its own source", () => {
    expect(sanitizeOccurrenceConstraints([{ occurrenceId: "a", targets: [{ occurrenceId: "a" }] }])).toEqual([]);
  });
});

describe("sanitizeOccurrenceConstraintRules", () => {
  it("only touches occurrence-constraint rules", () => {
    const other = { type: "weekend", config: { constraints: "keep" } };
    const result = sanitizeOccurrenceConstraintRules([
      other,
      { type: "occurrenceNoOverlap", config: { constraints: [{ occurrenceId: "", targets: [] }] } },
    ]);
    expect(result[0]).toBe(other);
    expect(result[1].config).toEqual({ constraints: [] });
  });

  it("tolerates a missing constraints list", () => {
    expect(sanitizeOccurrenceConstraintRules([{ type: "occurrenceMinGap", config: {} }])[0].config).toEqual({
      constraints: [],
    });
  });
});

import { pruneOccurrenceConstraintRules, isIncompleteConstraint } from "@/shared/calendar/rules/occurrence-constraints";

describe("pruneOccurrenceConstraintRules", () => {
  const rule = (constraints: unknown[]) => ({ type: "occurrenceNoOverlap", config: { constraints } });
  const own = new Set(["a", "b"]);
  const targets = new Set(["a", "b", "x"]);

  it("drops sources that are not own occurrences and targets that do not exist", () => {
    const [result] = pruneOccurrenceConstraintRules(
      [rule([{ occurrenceId: "a", targets: [{ occurrenceId: "x" }, { occurrenceId: "gone" }] }, { occurrenceId: "zzz", targets: [{ occurrenceId: "x" }] }])] as never,
      own,
      targets,
    );
    expect(result.config).toEqual({ constraints: [{ occurrenceId: "a", targets: [{ occurrenceId: "x" }] }] });
  });

  it("removes occurrence rules left without constraints but keeps other rules", () => {
    const weekend = { type: "weekend", config: {} };
    const result = pruneOccurrenceConstraintRules(
      [weekend, rule([{ occurrenceId: "a", targets: [{ occurrenceId: "gone" }] }]), { type: "occurrenceMinGap", config: {} }] as never,
      own,
      targets,
    );
    expect(result).toEqual([weekend]);
  });
});

describe("isIncompleteConstraint", () => {
  it("is true for a missing source or no targets", () => {
    expect(isIncompleteConstraint({ occurrenceId: "", targets: [{ occurrenceId: "b" }] })).toBe(true);
    expect(isIncompleteConstraint({ occurrenceId: "a", targets: [] })).toBe(true);
    expect(isIncompleteConstraint({ occurrenceId: "a", targets: [{ occurrenceId: "b" }] })).toBe(false);
  });
});
