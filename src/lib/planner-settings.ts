import { isValidStartMonth } from "./period";

// dailyMinutes: your own pace per campus day; without it the hours left are spread evenly.
export type PlanSettings = { targetMinutes: number; weekdays: number[]; dailyMinutes?: number };
export type MonthPlan = { settings: PlanSettings; future?: PlanSettings };
export type PlanBook = Record<string, MonthPlan>;

export const plannerStoragePrefix = (userId: number) => `logtime42_planner_v1_${userId}_`;

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const initialSettings: PlanSettings = { targetMinutes: 6000, weekdays: [1, 2, 3, 4, 5] };

function readSettings(value: unknown): PlanSettings | undefined {
  if (!value || typeof value !== "object" || !("targetMinutes" in value) || !("weekdays" in value)) return;
  const { targetMinutes, weekdays } = value;
  if (typeof targetMinutes !== "number" || !Number.isSafeInteger(targetMinutes) || targetMinutes < 0 ||
      !Array.isArray(weekdays) || !weekdays.every(day => Number.isInteger(day) && day >= 1 && day <= 7)) return;
  const settings: PlanSettings = { targetMinutes, weekdays: WEEKDAYS.filter(day => weekdays.includes(day)) };
  const daily = "dailyMinutes" in value ? value.dailyMinutes : undefined;
  if (typeof daily === "number" && Number.isSafeInteger(daily) && daily > 0) settings.dailyMinutes = daily;
  return settings;
}

export function readMonthPlan(raw: string | null): MonthPlan | undefined {
  if (!raw) return;
  try {
    const value = JSON.parse(raw);
    const settings = readSettings(value?.settings);
    if (settings) return { settings, future: readSettings(value.future) };
  } catch { /* An unreadable month falls back to the user's defaults. */ }
}

export function readPlanBook(storage: Storage, prefix: string): PlanBook {
  const book: PlanBook = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const month = key.slice(prefix.length);
    if (!isValidStartMonth(month)) continue;
    const plan = readMonthPlan(storage.getItem(key));
    if (plan) book[month] = plan;
  }
  return book;
}

export function settingsForMonth(book: PlanBook, month: string): PlanSettings {
  if (book[month]) return book[month].settings;
  const start = Object.keys(book).filter(key => key < month && book[key].future).sort().at(-1);
  return (start && book[start].future) || initialSettings;
}

export function updatedMonth(previous: MonthPlan | undefined, settings: PlanSettings, useForFuture: boolean): MonthPlan {
  return { settings, future: useForFuture ? settings : previous?.future };
}
