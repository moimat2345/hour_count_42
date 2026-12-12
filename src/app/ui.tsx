import { intlLocales, type Locale } from "@/lib/i18n";

export function Icon({ name, className = "" }: { name: "search" | "refresh" | "calendar" | "globe" | "arrow" | "logout" | "clock" | "info" | "chevron" | "back" | "sun" | "moon" | "monitor" | "check" | "cross" | "edit" | "chart"; className?: string }) {
  const paths = {
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.2 6.2A8 8 0 0 1 20 12M4 12a8 8 0 0 0 13.8 5.8" /></>,
    calendar: <><rect x="4" y="5" width="16" height="16" rx="3" /><path d="M8 3v4m8-4v4M4 11h16m-12 5h2m4 0h2" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" /></>,
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    logout: <><path d="M9 4H5v16h4m1-8h11m-4-4 4 4-4 4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10v.01" /></>,
    chevron: <path d="m8 10 4 4 4-4" />,
    back: <path d="M19 12H5m5-5-5 5 5 5" />,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>,
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 7 7 0 0 0 20.9 13Z" />,
    monitor: <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M12 17v4m-4 0h8" /></>,
    chart: <path d="M4 20V10m6 10V4m6 16v-7m4 7H3" />,
    check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
    cross: <path d="m7 7 10 10M17 7 7 17" />,
    edit: <><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></>,
  };
  return <svg className={`icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export const durationText = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;

export function Duration({ minutes, large = false }: { minutes: number; large?: boolean }) {
  return <span className={`duration${large ? " total-duration" : ""}`}>
    <span className="duration-part">{Math.floor(minutes / 60)}<span className="duration-unit"> h </span></span>
    <span className="duration-part">{String(minutes % 60).padStart(2, "0")}<span className="duration-unit"> min</span></span>
  </span>;
}

export const monthLabel = (month: string, locale: Locale, short = false) => new Intl.DateTimeFormat(intlLocales[locale], {
  month: short ? "short" : "long", year: "numeric", timeZone: "UTC",
}).format(new Date(`${month}-01T12:00:00Z`));
