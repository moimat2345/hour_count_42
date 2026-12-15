import { Temporal } from "@js-temporal/polyfill";
import type { PlanSettings } from "./planner-settings";

export type PlanDay = {
  date: string;
  day: number;
  weekday: number;
  today: boolean;
  // "done": a campus day after the date your own pace finishes the month.
  kind: "past" | "off" | "campus" | "done";
  minutes: number;
};

export function adjacentMonth(month: string, offset: number): string {
  return Temporal.PlainYearMonth.from(month).add({ months: offset }).toString();
}

export function buildSchedule(month: string, settings: PlanSettings, recorded: number, timeZone: string, now: Date, loggedToday = 0) {
  const first = Temporal.PlainDate.from(`${month}-01`);
  const today = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(timeZone).toPlainDate();
  const remaining = Math.max(0, settings.targetMinutes - recorded);
  const weeks: PlanDay[][] = [];
  const slots: { day: PlanDay; capacity: number }[] = [];

  for (let number = 1; number <= first.daysInMonth; number++) {
    const date = first.with({ day: number });
    const comparison = Temporal.PlainDate.compare(date, today);
    const day: PlanDay = {
      date: date.toString(), day: number, weekday: date.dayOfWeek, today: comparison === 0,
      kind: comparison < 0 ? "past" : settings.weekdays.includes(date.dayOfWeek) ? "campus" : "off",
      minutes: 0,
    };
    if (number === 1 || date.dayOfWeek === 1) weeks.push([]);
    weeks[weeks.length - 1].push(day);
    if (day.kind === "campus") {
      const start = Math.max(now.getTime(), date.toZonedDateTime(timeZone).epochMilliseconds);
      const end = date.add({ days: 1 }).toZonedDateTime(timeZone).epochMilliseconds;
      const capacity = Math.floor((end - start) / 60_000);
      if (capacity > 0) slots.push({ day, capacity });
    }
  }

  if (settings.dailyMinutes) {
    // Your own pace: fill campus days in date order until nothing is left. Today only gets what is
    // left of your pace after the time already logged today (that time is already in `recorded`).
    let left = remaining, finish: string | undefined;
    for (const { day } of slots) {
      if (left === 0) { day.kind = "done"; continue; }
      day.minutes = Math.min(day.today ? Math.max(0, settings.dailyMinutes - loggedToday) : settings.dailyMinutes, left);
      left -= day.minutes;
      if (left === 0) finish = day.date;
    }
    return { remaining, campusDays: slots.length, unallocated: left, finish, weeks: weeks.filter(week => week.some(day => day.kind !== "past")) };
  }

  // Fill shorter days first if the equal share would exceed the time left in them.
  // For the remaining dates, give spare whole minutes to the earliest dates.
  const shortestFirst = slots.sort((a, b) => a.capacity - b.capacity);
  let unallocated = remaining;
  let index = 0;
  while (index < shortestFirst.length) {
    const { day, capacity } = shortestFirst[index];
    if (capacity >= Math.ceil(unallocated / (shortestFirst.length - index))) break;
    day.minutes = capacity;
    unallocated -= capacity;
    index++;
  }
  const available = shortestFirst.slice(index).sort((a, b) => a.day.day - b.day.day);
  if (available.length) {
    const share = Math.floor(unallocated / available.length);
    const extra = unallocated % available.length;
    available.forEach(({ day }, i) => { day.minutes = share + (i < extra ? 1 : 0); });
    unallocated = 0;
  }
  return { remaining, campusDays: slots.length, unallocated, finish: undefined as string | undefined, weeks: weeks.filter(week => week.some(day => day.kind !== "past")) };
}
