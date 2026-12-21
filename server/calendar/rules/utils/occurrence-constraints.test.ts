import { describe, expect, it } from "vitest";
import { remapOccurrenceConstraintRules } from "./occurrence-constraints";
import type { IEventRule } from "@/shared/calendar/types";

describe("remapOccurrenceConstraintRules", () => {
  const idMap = new Map([["old-a", "new-a"], ["old-b", "new-b"]]);

  it("rewrites own occurrence ids (source and targets) and keeps other events' ids and days", () => {
    const rules: IEventRule[] = [
      {
        type: "occurrenceMinGap",
        config: { constraints: [{ occurrenceId: "old-a", targets: [{ occurrenceId: "old-b", minWorkingDays: 3 }, { occurrenceId: "other-event-occ", minWorkingDays: 1 }] }] },
      },
    ];
    const [out] = remapOccurrenceConstraintRules(rules, idMap);
    expect(out.config).toEqual({
      constraints: [{ occurrenceId: "new-a", targets: [{ occurrenceId: "new-b", minWorkingDays: 3 }, { occurrenceId: "other-event-occ", minWorkingDays: 1 }] }],
    });
  });

  it("leaves other rule types untouched and does not mutate the input", () => {
    const weekend: IEventRule = { type: "weekend", config: { checkStart: true } };
    const occ: IEventRule = { type: "occurrenceNoOverlap", config: { constraints: [{ occurrenceId: "old-a", targets: [] }] } };
    const out = remapOccurrenceConstraintRules([weekend, occ], idMap);
    expect(out[0]).toEqual(weekend);
    expect(out[0]).not.toBe(weekend);
    expect((occ.config.constraints as { occurrenceId: string }[])[0].occurrenceId).toBe("old-a");
  });

  it("tolerates malformed configs", () => {
    const bad: IEventRule = { type: "occurrenceNoOverlap", config: {} };
    expect(remapOccurrenceConstraintRules([bad], idMap)[0].config).toEqual({});
  });
});
