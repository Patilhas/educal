export interface IOccurrenceConstraintTarget {
  occurrenceId: string;
  /** Only used by the minimum-gap rule. */
  minWorkingDays?: number;
}

/** "This occurrence must not overlap / get closer than N working days to these ones." */
export interface IOccurrenceConstraint {
  occurrenceId: string;
  targets: IOccurrenceConstraintTarget[];
}

export interface IRuleFieldDefinition {
  id: string;
  type:
    | "checkbox"
    | "select"
    | "number"
    | "event-multiselect"
    | "event-constraints"
    | "occurrence-constraints"
    | "occurrence-gap-constraints";
  defaultValue: unknown;
}

export interface IRuleTranslations {
  label: string;
  fields: Record<string, string>;
  fieldLabels: Record<string, string>;
  messages: Record<string, string>;
}

export interface IRuleDefinitionMeta {
  id: string;
  fields: IRuleFieldDefinition[];
  translations: Record<string, IRuleTranslations>;
  hidden?: boolean;
}

export function computeDefaultConfig(fields: IRuleFieldDefinition[]): Record<string, unknown> {
  return Object.fromEntries(fields.map((f) => [f.id, f.defaultValue]));
}
