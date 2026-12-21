import { z } from "zod";
import { getAcademicYearRange, shiftDateByYears } from "@/shared/calendar/academic-year";
import { buildExportRows, type IExportRow } from "@/server/calendar/export/build-export-rows";
import { validateEventRule, getRulesMetadata, minDurationRule, minDaysToNextRule } from "@/server/calendar/rules";
import type { IRuleViolation } from "@/server/calendar/rules/types";
import { remapOccurrenceConstraintRules } from "@/server/calendar/rules/utils/occurrence-constraints";
import {
  isOccurrenceConstraintRule,
  pruneOccurrenceConstraintRules,
} from "@/shared/calendar/rules/occurrence-constraints";
import type {
  IAcademicYearMigrationResult,
  IAcademicYearRange,
  IAcademicYearValidationResult,
  ICalendarRuleIssue,
  IEvent,
  IVacationPeriod,
  IEventRule,
  IOccurrence,
} from "@/shared/calendar/types";
import {
  buildEventPayloadSchema,
  vacationPayloadSchema,
  patchOccurrenceSchema,
} from "@/server/calendar/schemas";
import { calendarData } from "@/server/calendar/data/calendar.data";
import type { IRequestWithAuth } from "@/server/auth/session";
import { DomainError } from "@/server/shared/domain-error";
import { withRolePolicy, type TRolePolicy } from "@/server/shared/authorize";

const toIsoString = (dateValue: string) => new Date(dateValue).toISOString();

// Methods below still take `request`/`requestUser` even where the method body no
// longer reads it: withRolePolicy's role extractor reads args[0] positionally for
// every method gated by the policy at the bottom of this file. Unused ones are
// prefixed with `_` and kept in the signature for that reason.
export class CalendarService {
  async listEvents(): Promise<IEvent[]> {
    return calendarData.listEvents();
  }

  async listEnums() {
    const [categories, classifications, statuses, responsibles] =
      await Promise.all([
        calendarData.listCategories(),
        calendarData.listClassifications(),
        calendarData.listStatuses(),
        calendarData.listResponsibles(),
      ]);

    return {
      categories,
      classifications: classifications.map((c) => c.value),
      statuses: statuses.map((s) => s.name),
      responsibles: responsibles.map((r) => r.value),
      rules: getRulesMetadata(),
    };
  }

  async exportAcademicYear(
    academicYearStart: number,
  ): Promise<{ academicYear: IAcademicYearRange; rows: IExportRow[] }> {
    const events = await calendarData.listEvents();
    return {
      academicYear: getAcademicYearRange(academicYearStart),
      rows: buildExportRows(events, academicYearStart),
    };
  }

  async createEvent(request: IRequestWithAuth, payload: unknown): Promise<IEvent> {
    const schema = await buildEventPayloadSchema();
    const parsed = schema.parse(payload);
    const academicYearStart =
      parsed.academicYearStart ?? new Date(parsed.occurrences[0].startDate).getFullYear();

    const newEvent: IEvent = {
      id: 0,
      name: parsed.name,
      objective: parsed.objective,
      academicYearStart,
      category: parsed.category,
      classification: parsed.classification,
      status: parsed.status,
      responsible: parsed.responsible,
      notifyDaysBefore: parsed.notifyDaysBefore,
      rules: parsed.rules,
      occurrences: parsed.occurrences.map((occurrence) => ({
        id: occurrence.id,
        description: occurrence.description,
        label: occurrence.label || undefined,
        startDate: toIsoString(occurrence.startDate),
        endDate: toIsoString(occurrence.endDate),
        minDays: occurrence.minDays,
        minDaysToNext: occurrence.minDaysToNext,
        notifyDaysBeforeOverride: occurrence.notifyDaysBeforeOverride,
      })),
      user: request.auth.user,
    };
    newEvent.rules = await this.pruneOccurrenceRules(newEvent.rules, newEvent.occurrences);

    try {
      return await calendarData.insertEventIntoAcademicYear(newEvent, academicYearStart);
    } catch (error) {
      throw this.mapPersistenceError(error);
    }
  }

  /**
   * Occurrence-constraint rules may only start from an occurrence of this same event and point
   * at occurrences that exist. Anything else (stale ids, blank rows, rules left empty) is dropped.
   */
  private async pruneOccurrenceRules(
    rules: IEventRule[],
    occurrences: IOccurrence[],
    selfEventId?: number,
  ): Promise<IEventRule[]> {
    if (!rules.some((rule) => isOccurrenceConstraintRule(rule.type))) return rules;
    const ownIds = new Set(occurrences.map((o) => o.id));
    const targetIds = new Set(ownIds);
    for (const other of await calendarData.listEvents()) {
      if (other.id === selfEventId) continue;
      for (const o of other.occurrences) targetIds.add(o.id);
    }
    return pruneOccurrenceConstraintRules(rules, ownIds, targetIds);
  }

  /** A repeated request (double click) hits a primary key: report it as a conflict, not a 500. */
  private mapPersistenceError(error: unknown): unknown {
    const code =
      (error as { code?: string })?.code ?? (error as { cause?: { code?: string } })?.cause?.code;
    if (code === "23505") {
      return new DomainError("CONFLICT", 409, "O evento já foi guardado (pedido duplicado)");
    }
    return error;
  }

  async updateEvent(_request: IRequestWithAuth, eventId: number, payload: unknown): Promise<IEvent> {
    const schema = await buildEventPayloadSchema();
    const parsed = schema.extend({ id: z.number().int().positive().optional() }).parse(payload);

    if (parsed.id && parsed.id !== eventId) {
      throw new DomainError("CONFLICT", 409, "O id no corpo não coincide com o da rota");
    }

    const existing = await calendarData.findEventById(eventId);
    if (!existing) {
      throw new DomainError("NOT_FOUND", 404, "Evento não encontrado");
    }

    const targetAcademicYearStart =
      parsed.academicYearStart ?? new Date(parsed.occurrences[0].startDate).getFullYear();

    const updatedEvent: IEvent = {
      id: eventId,
      name: parsed.name,
      objective: parsed.objective,
      academicYearStart: targetAcademicYearStart,
      category: parsed.category,
      classification: parsed.classification,
      status: parsed.status,
      responsible: parsed.responsible,
      notifyDaysBefore: parsed.notifyDaysBefore,
      rules: parsed.rules,
      occurrences: parsed.occurrences.map((occurrence) => ({
        id: occurrence.id,
        description: occurrence.description,
        label: occurrence.label || undefined,
        startDate: toIsoString(occurrence.startDate),
        endDate: toIsoString(occurrence.endDate),
        minDays: occurrence.minDays,
        minDaysToNext: occurrence.minDaysToNext,
        notifyDaysBeforeOverride: occurrence.notifyDaysBeforeOverride,
      })),
      user: existing.user,
    };
    updatedEvent.rules = await this.pruneOccurrenceRules(
      updatedEvent.rules,
      updatedEvent.occurrences,
      eventId,
    );

    // If academic year changed, remove from old and insert into new academic year
    if (existing.academicYearStart !== targetAcademicYearStart) {
      // delete existing event and insert into target year
      const deleted = await calendarData.deleteEvent(eventId);
      if (!deleted) throw new DomainError("NOT_FOUND", 404, "Evento não encontrado");

      try {
        const inserted = await calendarData.insertEventIntoAcademicYear(updatedEvent, targetAcademicYearStart);
        return inserted as IEvent;
      } catch (error) {
        throw this.mapPersistenceError(error);
      }
    }

    const saved = await calendarData
      .replaceEvent(eventId, updatedEvent)
      .catch((error: unknown) => {
        throw this.mapPersistenceError(error);
      });
    if (!saved) {
      throw new DomainError("NOT_FOUND", 404, "Evento não encontrado");
    }

    return saved;
  }

  async validateAcademicYear(academicYearStart: number): Promise<IAcademicYearValidationResult> {
    const academicYear = getAcademicYearRange(academicYearStart);
    const [events, vacations] = await Promise.all([
      calendarData.listEvents(),
      calendarData.listVacations(academicYearStart),
    ]);
    const academicYearEvents = events.filter(
      (event) => event.academicYearStart === academicYearStart,
    );

    const issues = academicYearEvents.flatMap((event) =>
      this.collectEventRuleIssues(event, academicYearStart, events, vacations),
    );

    return {
      academicYear,
      totalEvents: academicYearEvents.length,
      totalOccurrences: academicYearEvents.reduce(
        (count, event) => count + event.occurrences.length,
        0,
      ),
      issues,
    };
  }

  async migrateAcademicYear(
    _request: IRequestWithAuth,
    sourceAcademicYearStart: number,
  ): Promise<IAcademicYearMigrationResult> {
    const targetAcademicYearStart = sourceAcademicYearStart + 1;

    // Vacations migration
    const sourceVacations = await calendarData.listVacations(sourceAcademicYearStart);
    const targetVacations = await calendarData.listVacations(targetAcademicYearStart);
    const targetLabels = new Set(targetVacations.map((v) => v.label));
    let createdVacations = 0;
    let skippedVacations = 0;

    for (const v of sourceVacations) {
      if (targetLabels.has(v.label)) {
        skippedVacations++;
        continue;
      }
      await calendarData.upsertVacation(targetAcademicYearStart, {
        id: crypto.randomUUID(),
        label: v.label,
        startDate: shiftDateByYears(v.startDate, 1),
        endDate: shiftDateByYears(v.endDate, 1),
      });
      createdVacations++;
    }

    // Re-fetch after vacation migration so rule checks see the newly migrated vacations
    const updatedTargetVacations = await calendarData.listVacations(targetAcademicYearStart);

    // Events Migration
    const allEvents = await calendarData.listEvents();

    const sourceEvents = allEvents.filter(
      (event) => event.academicYearStart === sourceAcademicYearStart,
    );
    const targetEvents = allEvents.filter(
      (event) => event.academicYearStart === targetAcademicYearStart,
    );

    const existingBySignature = new Map(
      targetEvents.map((event) => [this.buildEventSignature(event), event]),
    );
    const existingSignatures = new Set(existingBySignature.keys());

    const issues: ICalendarRuleIssue[] = [];
    let createdEvents = 0;
    let skippedEvents = 0;

    // One id map for the whole batch, so occurrence rules that point at an
    // occurrence of another migrated event keep pointing at its new copy.
    const occurrenceIdMap = new Map(
      sourceEvents.flatMap((event) =>
        event.occurrences.map((o): [string, string] => [o.id, crypto.randomUUID()]),
      ),
    );

    // Events that already exist (identical) in the target year, or that repeat an earlier
    // source event of this batch, are skipped. Rules of other events that point at their
    // occurrences must use the occurrences that will exist; identical events have their
    // occurrences in the same order.
    const firstBySignature = new Map<string, IEvent>();
    for (const sourceEvent of sourceEvents) {
      const signature = this.buildEventSignature(
        this.cloneEventForAcademicYear(sourceEvent, targetAcademicYearStart),
      );
      const existing = existingBySignature.get(signature);
      if (existing && existing.occurrences.length === sourceEvent.occurrences.length) {
        sourceEvent.occurrences.forEach((occurrence, index) => {
          occurrenceIdMap.set(occurrence.id, existing.occurrences[index].id);
        });
        continue;
      }
      const first = firstBySignature.get(signature);
      if (first && first.occurrences.length === sourceEvent.occurrences.length) {
        sourceEvent.occurrences.forEach((occurrence, index) => {
          occurrenceIdMap.set(occurrence.id, occurrenceIdMap.get(first.occurrences[index].id)!);
        });
      } else {
        firstBySignature.set(signature, sourceEvent);
      }
    }

    const savedEvents: IEvent[] = [];

    for (const sourceEvent of sourceEvents) {
      const migratedEvent = this.cloneEventForAcademicYear(
        sourceEvent,
        targetAcademicYearStart,
        occurrenceIdMap,
      );
      const signature = this.buildEventSignature(migratedEvent);

      if (existingSignatures.has(signature)) {
        skippedEvents += 1;
        continue;
      }

      const saved = await calendarData.insertEventIntoAcademicYear(migratedEvent, targetAcademicYearStart);
      existingSignatures.add(signature);
      createdEvents += 1;
      savedEvents.push(saved);
    }

    // Validate once every copy exists, so rules can see occurrences of the other copies.
    const validationEvents = [...allEvents, ...savedEvents];
    for (const saved of savedEvents) {
      issues.push(
        ...this.collectEventRuleIssues(saved, targetAcademicYearStart, validationEvents, updatedTargetVacations),
      );
    }

    return {
      sourceAcademicYear: getAcademicYearRange(sourceAcademicYearStart),
      targetAcademicYear: getAcademicYearRange(targetAcademicYearStart),
      createdEvents,
      skippedEvents,
      createdVacations,
      skippedVacations,
      issues,
    };
  }

  async listAllVacations(): Promise<Record<number, IVacationPeriod[]>> {
    return calendarData.listAllVacations();
  }

  async createVacation(
    _request: IRequestWithAuth,
    academicYearStart: number,
    payload: unknown,
  ): Promise<IVacationPeriod> {
    const parsed = vacationPayloadSchema.parse(payload);
    return calendarData.upsertVacation(academicYearStart, {
      id: crypto.randomUUID(),
      label: parsed.label,
      startDate: new Date(parsed.startDate).toISOString(),
      endDate: new Date(parsed.endDate).toISOString(),
    });
  }

  async updateVacation(
    _request: IRequestWithAuth,
    academicYearStart: number,
    vacationId: string,
    payload: unknown,
  ): Promise<IVacationPeriod> {
    const parsed = vacationPayloadSchema.parse(payload);
    return calendarData.upsertVacation(academicYearStart, {
      id: vacationId,
      label: parsed.label,
      startDate: new Date(parsed.startDate).toISOString(),
      endDate: new Date(parsed.endDate).toISOString(),
    });
  }

  async deleteVacation(
    _request: IRequestWithAuth,
    academicYearStart: number,
    vacationId: string,
  ): Promise<void> {
    const removed = await calendarData.deleteVacation(academicYearStart, vacationId);
    if (!removed) {
      throw new DomainError("NOT_FOUND", 404, "Período de férias não encontrado");
    }
  }

  async deleteEvent(_request: IRequestWithAuth, eventId: number): Promise<void> {
    const removed = await calendarData.deleteEvent(eventId);
    if (!removed) {
      throw new DomainError("NOT_FOUND", 404, "Evento não encontrado");
    }
  }

  async updateOccurrence(
    _request: IRequestWithAuth,
    eventId: number,
    occurrenceId: string,
    payload: unknown,
  ): Promise<IEvent> {
    const parsed = patchOccurrenceSchema.parse(payload);

    if (!parsed.startDate && !parsed.endDate && !parsed.description && parsed.label === undefined) {
      throw new DomainError(
        "VALIDATION_ERROR",
        400,
        "Informe pelo menos um campo para atualizar a ocorrência",
      );
    }

    const existing = await calendarData.findEventById(eventId);
    if (!existing) {
      throw new DomainError("NOT_FOUND", 404, "Evento não encontrado");
    }

    const occurrence = existing.occurrences.find((item: IOccurrence) => item.id === occurrenceId);
    if (!occurrence) {
      throw new DomainError("NOT_FOUND", 404, "Ocorrência não encontrada");
    }

    const nextOccurrence: IOccurrence = {
      ...occurrence,
      description: parsed.description ?? occurrence.description,
      label: parsed.label === undefined ? occurrence.label : parsed.label || undefined,
      startDate: toIsoString(parsed.startDate ?? occurrence.startDate),
      endDate: toIsoString(parsed.endDate ?? occurrence.endDate),
    };

    if (new Date(nextOccurrence.endDate) <= new Date(nextOccurrence.startDate)) {
      throw new DomainError(
        "VALIDATION_ERROR",
        400,
        "A data de fim deve ser posterior à data de início",
      );
    }

    const updatedEvent: IEvent = {
      ...existing,
      occurrences: existing.occurrences.map((item: IOccurrence) =>
        item.id === occurrenceId ? nextOccurrence : item,
      ),
    };

    const saved = await calendarData.replaceEvent(eventId, updatedEvent);
    if (!saved) {
      throw new DomainError("NOT_FOUND", 404, "Evento não encontrado");
    }

    return saved;
  }

  private cloneEventForAcademicYear(
    event: IEvent,
    academicYearStart: number,
    sharedIdMap?: Map<string, string>,
  ): IEvent {
    const delta = academicYearStart - event.academicYearStart;
    const idMap =
      sharedIdMap ?? new Map(event.occurrences.map((o): [string, string] => [o.id, crypto.randomUUID()]));
    const remap = (id: string) => idMap.get(id) ?? id;
    return {
      ...structuredClone(event),
      id: 0,
      academicYearStart,
      rules: remapOccurrenceConstraintRules(event.rules, idMap),
      occurrences: event.occurrences.map((occurrence) => ({
        id: remap(occurrence.id),
        description: occurrence.description,
        label: occurrence.label,
        startDate: shiftDateByYears(occurrence.startDate, delta),
        endDate: shiftDateByYears(occurrence.endDate, delta),
        minDays: occurrence.minDays,
        minDaysToNext: occurrence.minDaysToNext,
        notifyDaysBeforeOverride: occurrence.notifyDaysBeforeOverride,
      })),
    };
  }

  private buildEventSignature(event: IEvent): string {
    return JSON.stringify({
      name: event.name,
      objective: event.objective,
      academicYearStart: event.academicYearStart,
      category: event.category,
      classification: event.classification,
      status: event.status,
      responsible: event.responsible,
      userId: event.user.id,
      occurrences: event.occurrences.map((occurrence) => ({
        description: occurrence.description,
        label: occurrence.label ?? null,
        startDate: occurrence.startDate,
        endDate: occurrence.endDate,
      })),
    });
  }

  private collectEventRuleIssues(event: IEvent, academicYearStart: number, allEvents: IEvent[], vacations: IVacationPeriod[] = []): ICalendarRuleIssue[] {
    const context = { allEvents, academicYearStart, vacations };
    const issues: ICalendarRuleIssue[] = [];

    const sortedOccurrences = [...event.occurrences].sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
    );

    const pushIssues = (occurrence: (typeof sortedOccurrences)[number], ruleType: string, violations: IRuleViolation[]) => {
      for (const v of violations) {
        issues.push({
          eventId: event.id,
          eventName: event.name,
          occurrenceId: occurrence.id,
          occurrenceDescription: occurrence.description,
          occurrenceLabel: occurrence.label,
          academicYearStart,
          date: v.date,
          ruleType,
          fieldLabelKey: v.fieldLabelKey,
          messageKey: v.messageKey,
          messageParams: v.messageParams,
        });
      }
    };

    for (const occurrence of sortedOccurrences) {
      for (const builtInRule of [minDurationRule, minDaysToNextRule]) {
        pushIssues(occurrence, builtInRule.id, builtInRule.validate(event, occurrence, {}, context));
      }

      for (const rule of (event.rules ?? [])) {
        pushIssues(occurrence, rule.type, validateEventRule(rule, event, occurrence, context));
      }
    }

    return issues;
  }
}

const calendarServiceInstance = new CalendarService();

export const calendarService = withRolePolicy(
  calendarServiceInstance,
  {
    listEvents: "any",
    exportAcademicYear: "any",
    listEnums: "any",
    createEvent: "editor",
    updateEvent: "editor",
    validateAcademicYear: "any",
    migrateAcademicYear: "editor",
    listAllVacations: "any",
    createVacation: "editor",
    updateVacation: "editor",
    deleteVacation: "editor",
    deleteEvent: "editor",
    updateOccurrence: "editor",
  } satisfies Partial<Record<keyof CalendarService, TRolePolicy>>,
  (args) => (args[0] as IRequestWithAuth).auth.user.role,
);
