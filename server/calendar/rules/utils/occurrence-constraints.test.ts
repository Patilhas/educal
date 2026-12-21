import { describe, expect, it } from "vitest";
import { remapOccurrenceConstraintRules, resolveTargets } from "./occurrence-constraints";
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

describe("malformed stored configs", () => {
  const occ = { id: "o1", description: "d", label: "L", startDate: "2027-01-01T10:00:00.000Z", endDate: "2027-01-01T11:00:00.000Z" };
  const event = {
    id: 1, name: "E", objective: "", category: "TFM", classification: "PLANEAMENTO", status: "POR_FAZER",
    responsible: "DIRECAO", rules: [], academicYearStart: 2026, occurrences: [occ],
    user: { id: "u", name: "U", picturePath: null, role: "editor" },
  } as never;

  it("resolveTargets ignores null constraints and null targets", () => {
    const config = { constraints: [null, { occurrenceId: "o1", targets: [null, { occurrenceId: 5 }] }] };
    expect(resolveTargets(config, event, occ as never, [event])).toEqual([]);
  });

  it("remapOccurrenceConstraintRules does not throw on null entries", () => {
    const rules = [
      { type: "occurrenceNoOverlap", config: { constraints: [null, { occurrenceId: "o1", targets: [null, { occurrenceId: "o2" }] }] } },
    ];
    const result = remapOccurrenceConstraintRules(rules, new Map([["o1", "n1"], ["o2", "n2"]]));
    expect(result[0].config).toEqual({ constraints: [{ occurrenceId: "n1", targets: [{ occurrenceId: "n2" }] }] });
  });
});
