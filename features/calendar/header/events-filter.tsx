"use client";

import { useMemo, useState } from "react";
import { CheckIcon, ListFilter, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCalendar } from "@/features/calendar/contexts/calendar-context";
import { useTranslations } from "@/i18n/use-translations";
import type { IEvent } from "@/shared/calendar/types";

export function EventsFilter() {
  const { allEvents, academicYearStart, selectedEventIds, setSelectedEventIds } = useCalendar();
  const { t } = useTranslations();
  const [open, setOpen] = useState(false);

  const yearEvents = useMemo(
    () => allEvents.filter((e) => e.academicYearStart === academicYearStart),
    [allEvents, academicYearStart],
  );

  const byCategory = useMemo(() => {
    const map = new Map<string, IEvent[]>();
    for (const event of yearEvents) {
      if (!map.has(event.category)) map.set(event.category, []);
      map.get(event.category)!.push(event);
    }
    return map;
  }, [yearEvents]);

  // Ignore ids that do not belong to the current academic year.
  const activeIds = useMemo(
    () => selectedEventIds.filter((id) => yearEvents.some((e) => e.id === id)),
    [selectedEventIds, yearEvents],
  );

  const toggle = (id: number) => {
    setSelectedEventIds(
      selectedEventIds.includes(id)
        ? selectedEventIds.filter((v) => v !== id)
        : [...selectedEventIds, id],
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={activeIds.length > 0 ? "secondary" : "outline"}
          className="cursor-pointer gap-2"
        >
          <ListFilter className="h-4 w-4" />
          {activeIds.length > 0
            ? t("calendar.filters.eventsFilter.buttonActive", { count: activeIds.length })
            : t("calendar.filters.eventsFilter.button")}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder={t("calendar.filters.eventsFilter.search")} />
          <CommandList className="max-h-64">
            <CommandEmpty>{t("calendar.filters.eventsFilter.empty")}</CommandEmpty>
            {[...byCategory.entries()].map(([category, categoryEvents]) => (
              <CommandGroup key={category} heading={t(`calendar.categories.${category}` as never)}>
                {categoryEvents.map((event) => (
                  <CommandItem
                    key={event.id}
                    value={`${event.id}-${event.name}`}
                    onSelect={() => toggle(event.id)}
                  >
                    <span className="truncate">{event.name}</span>
                    {selectedEventIds.includes(event.id) && (
                      <CheckIcon className="ml-auto size-4 text-blue-500" />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
          <CommandSeparator />
          <div className="p-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-start gap-2"
              disabled={activeIds.length === 0}
              onClick={() => setSelectedEventIds([])}
            >
              <RefreshCcw className="size-3.5" />
              {t("calendar.filters.eventsFilter.clear")}
            </Button>
          </div>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
