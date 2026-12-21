"use client";

import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { CheckIcon, ChevronDown, ChevronRight, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTranslations } from "@/i18n/use-translations";
import type { IOccurrenceConstraint } from "@/shared/calendar/rules/types";
import { isIncompleteConstraint } from "@/shared/calendar/rules/occurrence-constraints";
import type { IEvent } from "@/shared/calendar/types";

export interface IOwnOccurrenceOption {
  id: string;
  label: string;
  startDate?: string;
}

interface Props {
  value: IOccurrenceConstraint[];
  onChange: (constraints: IOccurrenceConstraint[]) => void;
  /** Labelled occurrences of the event being edited (current form values). */
  ownOccurrences: IOwnOccurrenceOption[];
  /** Events of the academic year, used for the "other events" tree. */
  events: IEvent[];
  currentEventId?: number;
  withDays?: boolean;
}

const K = "calendar.dialogs.addEditEvent.rules.occurrenceConstraintList";

function shortDate(iso?: string) {
  if (!iso) return "";
  try {
    return format(parseISO(iso), "dd/MM");
  } catch {
    return "";
  }
}

export function OccurrenceConstraintList({
  value,
  onChange,
  ownOccurrences,
  events,
  currentEventId,
  withDays = false,
}: Props) {
  const { t } = useTranslations();

  const otherEvents = useMemo(
    () =>
      events.filter(
        (e) => e.id !== currentEventId && e.occurrences.some((o) => o.label?.trim()),
      ),
    [events, currentEventId],
  );

  const labelById = useMemo(() => {
    const map = new Map<string, { label: string; context: string }>();
    for (const o of ownOccurrences) map.set(o.id, { label: o.label, context: "" });
    for (const e of otherEvents)
      for (const o of e.occurrences)
        if (o.label?.trim()) map.set(o.id, { label: o.label.trim(), context: e.name });
    return map;
  }, [ownOccurrences, otherEvents]);

  const update = (index: number, next: IOccurrenceConstraint) =>
    onChange(value.map((c, i) => (i === index ? next : c)));

  const usedSources = new Set(value.map((c) => c.occurrenceId));
  const freeOwn = ownOccurrences.filter((o) => !usedSources.has(o.id));

  return (
    <div className="space-y-2">
      {ownOccurrences.length === 0 && (
        <p className="text-xs text-muted-foreground">{t(`${K}.noLabels` as never)}</p>
      )}

      {value.map((constraint, index) => {
        const sourceMissing =
          constraint.occurrenceId !== "" &&
          !ownOccurrences.some((o) => o.id === constraint.occurrenceId);
        const missingTargetIds = constraint.targets
          .filter((x) => !labelById.has(x.occurrenceId))
          .map((x) => x.occurrenceId);
        const sourceOptions = ownOccurrences.filter(
          (o) => o.id === constraint.occurrenceId || !usedSources.has(o.id),
        );
        const toggleTarget = (id: string) => {
          const exists = constraint.targets.some((x) => x.occurrenceId === id);
          update(index, {
            ...constraint,
            targets: exists
              ? constraint.targets.filter((x) => x.occurrenceId !== id)
              : [...constraint.targets, { occurrenceId: id, ...(withDays ? { minWorkingDays: 2 } : {}) }],
          });
        };

        return (
          <div
            key={constraint.occurrenceId || `new-${index}`}
            className="space-y-2 rounded-md border bg-background p-2.5"
          >
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
                  {t(`${K}.source` as never)}
                </span>
                <Select
                  value={sourceMissing ? "" : constraint.occurrenceId}
                  onValueChange={(id) =>
                    update(index, {
                      ...constraint,
                      occurrenceId: id,
                      // the new source cannot be a target of itself
                      targets: constraint.targets.filter((x) => x.occurrenceId !== id),
                    })
                  }
                >
                  <SelectTrigger
                    size="sm"
                    className={`w-full text-xs ${sourceMissing ? "border-destructive" : ""}`}
                  >
                    <SelectValue placeholder={t(`${K}.sourcePlaceholder` as never)} />
                  </SelectTrigger>
                  <SelectContent>
                    {sourceOptions.map((o) => (
                      <SelectItem key={o.id} value={o.id} className="text-xs">
                        <span className="truncate font-medium">{o.label}</span>
                        {o.startDate && (
                          <span className="ml-2 text-muted-foreground">{shortDate(o.startDate)}</span>
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {sourceMissing && (
                  <p className="text-xs text-destructive">{t(`${K}.sourceMissing` as never)}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onChange(value.filter((_, i) => i !== index))}
                className="text-muted-foreground hover:text-foreground"
                aria-label={t("calendar.dialogs.addEditEvent.rules.removeRule")}
              >
                <X className="size-3.5" />
              </button>
            </div>

            <p className="text-xs">
              {t(withDays ? (`${K}.targetsGap` as never) : (`${K}.targets` as never))}
            </p>

            {constraint.targets.length > 0 && (
              <div className="space-y-1">
                {constraint.targets.map((target) => {
                  const info = labelById.get(target.occurrenceId);
                  return (
                    <div key={target.occurrenceId} className="flex items-center gap-2 text-xs">
                      <span
                        className={`min-w-0 flex-1 truncate rounded-md px-2 py-0.5 ${
                          info ? "bg-secondary" : "bg-destructive/10 text-destructive"
                        }`}
                      >
                        {info?.label ?? t(`${K}.missing` as never)}
                        {info?.context && (
                          <span className="text-muted-foreground"> · {info.context}</span>
                        )}
                      </span>
                      {withDays && (
                        <>
                          <input
                            type="number"
                            min={1}
                            max={365}
                            aria-label={t("calendar.dialogs.addEditEvent.rules.eventConstraintList.daysLabel")}
                            // Uncontrolled so the field can be cleared while typing; only valid values are stored.
                            defaultValue={target.minWorkingDays ?? 2}
                            onChange={(e) => {
                              const days = Number(e.target.value);
                              if (!Number.isInteger(days) || days < 1 || days > 365) return;
                              update(index, {
                                ...constraint,
                                targets: constraint.targets.map((x) =>
                                  x.occurrenceId === target.occurrenceId ? { ...x, minWorkingDays: days } : x,
                                ),
                              });
                            }}
                            onBlur={(e) => {
                              e.target.value = String(target.minWorkingDays ?? 2);
                            }}
                            className="h-6 w-14 rounded border border-input bg-background px-2 text-xs"
                          />
                          <span className="text-muted-foreground">
                            {t("calendar.dialogs.addEditEvent.rules.eventConstraintList.daysLabel")}
                          </span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleTarget(target.occurrenceId)}
                        className="text-muted-foreground hover:text-foreground"
                        aria-label={t(`${K}.removeTarget` as never)}
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {missingTargetIds.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs text-destructive hover:text-destructive"
                onClick={() =>
                  update(index, {
                    ...constraint,
                    targets: constraint.targets.filter((x) => !missingTargetIds.includes(x.occurrenceId)),
                  })
                }
              >
                {t(`${K}.removeMissing` as never)}
              </Button>
            )}

            <TargetPicker
              ownOptions={ownOccurrences.filter((o) => o.id !== constraint.occurrenceId)}
              otherEvents={otherEvents}
              selected={new Set(constraint.targets.map((x) => x.occurrenceId))}
              onToggle={toggleTarget}
              disabled={!constraint.occurrenceId}
            />
          </div>
        );
      })}

      {value.some(isIncompleteConstraint) && (
        <p className="text-xs text-amber-600 dark:text-amber-500">{t(`${K}.incomplete` as never)}</p>
      )}

      {freeOwn.length > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 text-xs"
          onClick={() => onChange([...value, { occurrenceId: "", targets: [] }])}
        >
          <Plus className="size-3" />
          {t(`${K}.add` as never)}
        </Button>
      )}
    </div>
  );
}

function TargetPicker({
  ownOptions,
  otherEvents,
  selected,
  onToggle,
  disabled,
}: {
  ownOptions: IOwnOccurrenceOption[];
  otherEvents: IEvent[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  disabled: boolean;
}) {
  const { t } = useTranslations();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set(["own"]));

  const q = query.trim().toLowerCase();
  const searching = q.length > 0;
  const isOpen = (key: string) => searching || expanded.has(key);
  const toggleOpen = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const ownFiltered = ownOptions.filter((o) => !searching || o.label.toLowerCase().includes(q));

  const tree = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const byCategory = new Map<string, { event: IEvent; occurrences: IEvent["occurrences"] }[]>();
    for (const event of otherEvents) {
      const occurrences = event.occurrences.filter((o) => {
        const label = o.label?.trim();
        if (!label) return false;
        return !needle || label.toLowerCase().includes(needle) || event.name.toLowerCase().includes(needle);
      });
      if (occurrences.length === 0) continue;
      if (!byCategory.has(event.category)) byCategory.set(event.category, []);
      byCategory.get(event.category)!.push({ event, occurrences });
    }
    return [...byCategory.entries()];
  }, [otherEvents, query]);

  const row = (id: string, label: string, date?: string) => (
    <button
      key={id}
      type="button"
      onClick={() => onToggle(id)}
      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent"
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {date && <span className="shrink-0 text-muted-foreground">{shortDate(date)}</span>}
      {selected.has(id) && <CheckIcon className="size-3.5 shrink-0 text-blue-500" />}
    </button>
  );

  const header = (key: string, text: string, depth: 0 | 1) => (
    <button
      type="button"
      onClick={() => toggleOpen(key)}
      className={`flex w-full items-center gap-1 rounded px-2 py-1 text-left text-xs font-medium hover:bg-accent ${depth === 1 ? "pl-5" : ""}`}
    >
      {isOpen(key) ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
      <span className="truncate">{text}</span>
    </button>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-7 text-xs" disabled={disabled}>
          {t(`${K}.pick` as never)}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start" collisionPadding={12}>
        <div className="border-b p-2">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(`${K}.search` as never)}
            className="h-7 w-full rounded border border-input bg-background px-2 text-xs"
          />
        </div>
        <div
          className="overflow-y-auto p-1"
          // Never taller than the space Radix has on the chosen side (it flips to
          // the side with more room), so the list is not cut off by the viewport.
          style={{ maxHeight: "min(18rem, calc(var(--radix-popover-content-available-height) - 4.5rem))" }}
          onWheelCapture={(e) => e.stopPropagation()}
        >
          {ownFiltered.length > 0 && (
            <div>
              {header("own", t(`${K}.thisEvent` as never), 0)}
              {isOpen("own") && (
                <div className="pl-3">{ownFiltered.map((o) => row(o.id, o.label, o.startDate))}</div>
              )}
            </div>
          )}

          {tree.map(([category, items]) => (
            <div key={category}>
              {header(`cat:${category}`, t(`calendar.categories.${category}` as never), 0)}
              {isOpen(`cat:${category}`) &&
                items.map(({ event, occurrences }) => (
                  <div key={event.id}>
                    {header(`ev:${event.id}`, event.name, 1)}
                    {isOpen(`ev:${event.id}`) && (
                      <div className="pl-8">
                        {occurrences.map((o) => row(o.id, o.label!.trim(), o.startDate))}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          ))}

          {ownFiltered.length === 0 && tree.length === 0 && (
            <p className="p-3 text-center text-xs text-muted-foreground">{t(`${K}.empty` as never)}</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
