"use client";

import {
  eachDayOfInterval,
  format,
  isWithinInterval,
  parseISO,
  startOfMonth,
  endOfMonth,
  addMonths,
} from "date-fns";
import { cn } from "@/lib/utils";

type MemberAvailability = {
  name: string;
  ranges: Array<{ start: string; end: string }>;
};

export function ConsensusCalendar({
  members,
  highlightDates,
}: {
  members: MemberAvailability[];
  highlightDates?: string[];
}) {
  const monthStart = startOfMonth(new Date());
  const monthEnd = endOfMonth(addMonths(new Date(), 1));
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

  function availabilityCount(day: Date) {
    return members.filter((m) =>
      m.ranges.some((r) => {
        try {
          return isWithinInterval(day, {
            start: parseISO(r.start),
            end: parseISO(r.end),
          });
        } catch {
          return false;
        }
      }),
    ).length;
  }

  return (
    <div className="max-w-full space-y-2 overflow-x-auto">
      <p className="text-sm font-medium">Group availability</p>
      <div className="min-w-[280px]">
        <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] sm:gap-1 sm:text-xs">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <div key={i} className="font-medium text-zinc-500">
            {d}
          </div>
        ))}
        {days.map((day) => {
          const count = availabilityCount(day);
          const total = members.length || 1;
          const ratio = count / total;
          const highlighted = highlightDates?.includes(format(day, "yyyy-MM-dd"));

          return (
            <div
              key={day.toISOString()}
              className={cn(
                "rounded p-1",
                ratio === 1 && "bg-emerald-200 text-emerald-900",
                ratio > 0 && ratio < 1 && "bg-amber-100 text-amber-900",
                ratio === 0 && "bg-zinc-50 text-zinc-400",
                highlighted && "ring-2 ring-blue-500",
              )}
              title={`${format(day, "MMM d")}: ${count}/${total} available`}
            >
              {format(day, "d")}
            </div>
          );
        })}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-xs text-zinc-500 sm:gap-3">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-emerald-200" /> All free
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-amber-100" /> Partial
        </span>
      </div>
    </div>
  );
}
