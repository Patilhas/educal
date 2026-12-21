import { CheckIcon, Filter, RefreshCcw } from "lucide-react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Toggle } from "@/components/ui/toggle";
import { useCalendar } from "@/features/calendar/contexts/calendar-context";
import {
	getEventCategoryLabel,
	getFilterDotColorClass,
} from "@/features/calendar/helpers";
import { useTranslations } from "@/i18n/use-translations";

export function FilterEvents() {
	const {
		selectedCategories,
		selectedEventIds,
		selectedUserId,
		filterEventsBySelectedCategories,
		clearFilter,
		getEventColor,
		eventEnums,
	} = useCalendar();
	const { t } = useTranslations();
	const hasActiveFilters =
		selectedCategories.length > 0 || selectedEventIds.length > 0 || selectedUserId !== "all";

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Toggle
					variant="outline"
					// highlighted while any filter (category, event or user) is hiding something
					pressed={hasActiveFilters}
					className={`relative cursor-pointer w-fit ${hasActiveFilters ? "bg-accent text-accent-foreground" : ""}`}
				>
					<Filter className="h-4 w-4" />
					{hasActiveFilters && (
						<span aria-hidden className="absolute right-1 top-1 size-2 rounded-full bg-blue-500" />
					)}
				</Toggle>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-[220px]">
				{eventEnums.categories.map(({ value }) => (
					<DropdownMenuItem
						key={value}
						className="flex items-center gap-2 cursor-pointer"
						onClick={(e) => {
							e.preventDefault();
							filterEventsBySelectedCategories(value);
						}}
					>
						<div
							className={`size-3.5 rounded-full ${getFilterDotColorClass(getEventColor(value))}`}
						/>
						<span className="flex justify-center items-center gap-2">
							{t(getEventCategoryLabel(value))}
							<span>
								{selectedCategories.includes(value) && (
									<span className="text-blue-500">
										<CheckIcon className="size-4" />
									</span>
								)}
							</span>
						</span>
					</DropdownMenuItem>
				))}
				<Separator className="my-2" />
				<DropdownMenuItem
					disabled={!hasActiveFilters}
					className="flex gap-2 cursor-pointer"
					onClick={(e) => {
						e.preventDefault();
						clearFilter();
					}}
				>
					<RefreshCcw className="size-3.5" />
					{t("calendar.filters.clearFilter")}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
