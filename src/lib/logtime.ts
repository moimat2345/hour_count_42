import { Temporal } from "@js-temporal/polyfill";
import { isValidStartMonth, START_MONTH } from "./period";

export type Location = { id?: number; begin_at: string; end_at: string | null };
export type MonthTotal = { month: string; minutes: number; milliseconds: number };
export type Logtime = {
  startMonth: string;
  totalMinutes: number;
  totalMilliseconds: number;
  months: MonthTotal[];
  timeZone: string;
  asOf: string;
  hasActiveSession: boolean;
  // Time logged since local midnight, for the planner's daily pace.
  todayMilliseconds: number;
};

export function startOfTracking(timeZone: string, startMonth = START_MONTH): number {
  if (!isValidStartMonth(startMonth)) throw new Error("Invalid start month");
  return Temporal.PlainDate.from(`${startMonth}-01`)
    .toZonedDateTime(timeZone).epochMilliseconds;
}

export function calculateLogtime(
  locations: Location[],
  { timeZone, now, startMonth = START_MONTH }: { timeZone: string; now: Date; startMonth?: string },
): Logtime {
  const start = startOfTracking(timeZone, startMonth);
  const end = now.getTime();
  if (!Number.isFinite(end)) throw new Error("Invalid snapshot time");

  const intervals: [number, number][] = [];
  let hasActiveSession = false;
  for (const location of locations) {
    // Temporal requires an offset: an ambiguous timestamp must never silently
    // be interpreted in the Vercel server's timezone.
    const from = Temporal.Instant.from(location.begin_at).epochMilliseconds;
    const until = location.end_at === null ? end : Temporal.Instant.from(location.end_at).epochMilliseconds;
    if (location.end_at !== null && until < from) throw new Error("Invalid location interval");
    if (location.end_at === null && from <= end) hasActiveSession = true;
    const clipped: [number, number] = [Math.max(from, start), Math.min(until, end)];
    if (clipped[1] > clipped[0]) intervals.push(clipped);
  }

  intervals.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const interval of intervals) {
    const previous = merged.at(-1);
    if (previous && interval[0] <= previous[1]) previous[1] = Math.max(previous[1], interval[1]);
    else merged.push([...interval]);
  }

  const months: MonthTotal[] = [];
  let month = Temporal.PlainDate.from(`${startMonth}-01`);
  // <= intentionally includes a new month with zero minutes at exactly midnight.
  while (month.toZonedDateTime(timeZone).epochMilliseconds <= end) {
    const monthStart = month.toZonedDateTime(timeZone).epochMilliseconds;
    // Resolve each first calendar day independently: a skipped midnight must
    // not carry a 01:00 boundary into every subsequent month.
    const nextMonth = month.add({ months: 1 });
    const monthEnd = Math.min(nextMonth.toZonedDateTime(timeZone).epochMilliseconds, end);
    let milliseconds = 0;
    for (const [from, until] of merged) {
      milliseconds += Math.max(0, Math.min(until, monthEnd) - Math.max(from, monthStart));
    }
    months.push({
      month: `${month.year}-${String(month.month).padStart(2, "0")}`,
      milliseconds,
      minutes: Math.floor(milliseconds / 60_000),
    });
    month = nextMonth;
  }
  const totalMilliseconds = months.reduce((sum, month) => sum + month.milliseconds, 0);
  const todayStart = Temporal.Instant.fromEpochMilliseconds(end).toZonedDateTimeISO(timeZone).toPlainDate().toZonedDateTime(timeZone).epochMilliseconds;
  const todayMilliseconds = merged.reduce((sum, [from, until]) => sum + Math.max(0, Math.min(until, end) - Math.max(from, todayStart)), 0);
  return { months, startMonth, totalMilliseconds, totalMinutes: Math.floor(totalMilliseconds / 60_000), timeZone, asOf: now.toISOString(), hasActiveSession, todayMilliseconds };
}

/** The same result as calculating from a later start month: totals add the exact milliseconds of the kept months. */
export function sliceFrom<T extends Logtime>(result: T, startMonth: string): T {
  const months = result.months.filter(month => month.month >= startMonth);
  const totalMilliseconds = months.reduce((sum, month) => sum + month.milliseconds, 0);
  return { ...result, months, startMonth, totalMilliseconds, totalMinutes: Math.floor(totalMilliseconds / 60_000) };
}
