import { z } from "zod";
import { calendarData } from "@/server/calendar/data/calendar.data";
import { DomainError } from "@/server/shared/domain-error";
import { SERVER_RULES } from "@/server/calendar/rules";
import { isOccurrenceConstraintRule } from "@/shared/calendar/rules/occurrence-constraints";

// Dates drive day-by-day rule loops, so they are kept inside a sane window.
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;
const MAX_OCCURRENCE_YEARS = 5;
const MAX_OCCURRENCES_PER_EVENT = 200;
const MAX_RULES_PER_EVENT = 20;

const dateLikeString = z
  .string()
  .min(1)
  .refine((value) => !Number.isNaN(new Date(value).getTime()), {
    message: "Data inválida",
  })
  .refine(
    (value) => {
      const year = new Date(value).getUTCFullYear();
      return year >= MIN_YEAR && year <= MAX_YEAR;
    },
    { message: `A data tem de estar entre ${MIN_YEAR} e ${MAX_YEAR}` },
  );

export const occurrencePayloadSchema = z
  .object({
    id: z.string().min(1),
    description: z.string().min(1),
    label: z.string().trim().max(60).optional(),
    startDate: dateLikeString,
    endDate: dateLikeString,
    minDays: z.number().int().positive().optional(),
    minDaysToNext: z.number().int().positive().optional(),
    notifyDaysBeforeOverride: z.number().int().positive().optional(),
  })
  .refine((value) => new Date(value.endDate) > new Date(value.startDate), {
    message: "A data de fim deve ser posterior à data de início",
    path: ["endDate"],
  })
  .refine(
    (value) =>
      new Date(value.endDate).getTime() - new Date(value.startDate).getTime() <=
      MAX_OCCURRENCE_YEARS * 366 * 86_400_000,
    { message: `Uma ocorrência não pode durar mais de ${MAX_OCCURRENCE_YEARS} anos`, path: ["endDate"] },
  );

const occurrenceIdSchema = z.string().min(1).max(100);

/** Config of occurrenceNoOverlap / occurrenceMinGap. Bounded so a payload cannot be abusive. */
export const occurrenceConstraintsConfigSchema = z.object({
  constraints: z
    .array(
      z.object({
        occurrenceId: occurrenceIdSchema,
        targets: z
          .array(
            z.object({
              occurrenceId: occurrenceIdSchema,
              minWorkingDays: z.number().int().min(1).max(365).optional(),
            }),
          )
          .max(100),
      }),
    )
    .max(100),
});

/**
 * Build a Zod event schema whose enum values are loaded dynamically from the
 * data layer.  Call this inside a request handler — never at module load time —
 * so that the data is always fresh.
 */
export async function buildEventPayloadSchema() {
  const [categories, classifications, statuses, responsibles] =
    await Promise.all([
      calendarData.listCategories(),
      calendarData.listClassifications(),
      calendarData.listStatuses(),
      calendarData.listResponsibles(),
    ]);

  const categoryValues = categories.map((c) => c.value);
  const classificationValues = classifications.map((c) => c.value);
  const statusValues = statuses.map((s) => s.name);
  const responsibleValues = responsibles.map((r) => r.value);

  if (
    categoryValues.length === 0 ||
    classificationValues.length === 0 ||
    statusValues.length === 0 ||
    responsibleValues.length === 0
  ) {
    throw new DomainError(
      "INTERNAL_ERROR",
      500,
      "Unable to build event schema: reference data (categories, classifications, statuses, or responsibles) is empty."
    );
  }

  return z.object({
    name: z.string().min(1),
    objective: z.string().min(1),
    academicYearStart: z.number().int().min(MIN_YEAR).max(MAX_YEAR).optional(),
    category: z.enum(categoryValues as [string, ...string[]]),
    classification: z.enum(classificationValues as [string, ...string[]]),
    status: z.enum(statusValues as [string, ...string[]]),
    responsible: z.enum(responsibleValues as [string, ...string[]]),
    notifyDaysBefore: z.number().int().positive().optional(),
    rules: z.array(
      z.object({
        type: z.string().refine(
          (t) => SERVER_RULES.some((r) => r.id === t),
          "Tipo de regra inválido",
        ),
        config: z.record(z.string(), z.unknown()),
      }).superRefine((rule, ctx) => {
        if (!isOccurrenceConstraintRule(rule.type)) return;
        if (!occurrenceConstraintsConfigSchema.safeParse(rule.config).success) {
          ctx.addIssue({ code: "custom", path: ["config"], message: "Configuração de regra inválida" });
        }
      }),
    ).max(MAX_RULES_PER_EVENT).optional().default([]).refine(
      (rules) => new Set(rules.map((r) => r.type)).size === rules.length,
      "Não podem existir regras duplicadas",
    ),
    occurrences: z.array(occurrencePayloadSchema).min(1).max(MAX_OCCURRENCES_PER_EVENT),
  });
}

export const patchOccurrenceSchema = z.object({
  description: z.string().min(1).optional(),
  label: z.string().trim().max(60).optional(),
  startDate: dateLikeString.optional(),
  endDate: dateLikeString.optional(),
});

export const vacationPayloadSchema = z
  .object({
    label: z.string().min(1),
    startDate: dateLikeString,
    endDate: dateLikeString,
  })
  .refine((v) => new Date(v.endDate) > new Date(v.startDate), {
    message: "A data de fim deve ser posterior à data de início",
    path: ["endDate"],
  });
