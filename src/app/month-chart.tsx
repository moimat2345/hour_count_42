"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { intlLocales, messages, type Locale } from "@/lib/i18n";
import type { MonthTotal } from "@/lib/logtime";
import { adjacentMonth } from "@/lib/planner";
import { Duration, durationText, monthLabel } from "./ui";

const CARRIED_KEY = "logtime42_chart_carried";

/** `carried` (minutes brought from the previous month) is given only for your own logtime. */
export default function MonthChart({ months, locale, currentMonth, carried, onActiveMonthChange }: {
  months: MonthTotal[]; locale: Locale; currentMonth?: string; carried?: Record<string, number>; onActiveMonthChange?: (month: string | null) => void;
}) {
  const t = messages[locale];
  const tooltipId = useId();
  const root = useRef<HTMLDivElement>(null);
  // When the tooltip moves away from a resting cursor, the browser reports the column now under it at the
  // same position. Only a pointer that changed position may take over from the keyboard.
  const lastPointer = useRef<string | null>(null);
  const pointerMoved = (event: ReactPointerEvent<HTMLElement>) => lastPointer.current !== `${event.clientX},${event.clientY}`;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [showCarried, setShowCarried] = useState(true);
  const carriedOf = (month: string) => carried && showCarried ? carried[month] ?? 0 : 0;
  const visibleMonths = months.slice(-12);
  const active = activeIndex === null ? null : visibleMonths[activeIndex];
  const maxHours = Math.max(1, ...visibleMonths.map(month => month.milliseconds / 3_600_000 + carriedOf(month.month) / 60));
  // One faint guide per step: every 25 h for usual months, wider for very small or very large values.
  const step = maxHours <= 4 ? 1 : maxHours <= 20 ? 5 : maxHours <= 200 ? 25 : maxHours <= 400 ? 50 : 100;
  const ceiling = Math.ceil(maxHours / step) * step;
  const ticks = Array.from({ length: ceiling / step + 1 }, (_, index) => ceiling - index * step);
  const number = new Intl.NumberFormat(intlLocales[locale], { maximumFractionDigits: 2 });

  useEffect(() => {
    try { setShowCarried(localStorage.getItem(CARRIED_KEY) !== "hidden"); } catch { /* Shown by default. */ }
  }, []);
  useEffect(() => { onActiveMonthChange?.(active?.month ?? null); }, [active?.month, onActiveMonthChange]);

  function toggleCarried(show: boolean) {
    setShowCarried(show);
    try { if (show) localStorage.removeItem(CARRIED_KEY); else localStorage.setItem(CARRIED_KEY, "hidden"); } catch { /* Kept for this visit. */ }
  }
  const activeCarried = active ? carriedOf(active.month) : 0;
  const previousName = (month: string) => new Intl.DateTimeFormat(intlLocales[locale], { month: "long", timeZone: "UTC" }).format(new Date(`${adjacentMonth(month, -1)}-01T12:00:00Z`));
  useEffect(() => {
    if (activeIndex === null) return;
    function dismiss(event: KeyboardEvent) { if (event.key === "Escape") setActiveIndex(null); }
    function outside(event: PointerEvent) { if (!root.current?.contains(event.target as Node)) setActiveIndex(null); }
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", outside);
    return () => { document.removeEventListener("keydown", dismiss); document.removeEventListener("pointerdown", outside); };
  }, [activeIndex]);

  return <div className="month-chart" ref={root}
    onPointerMove={event => { lastPointer.current = `${event.clientX},${event.clientY}`; }}
    onPointerLeave={event => { lastPointer.current = null; if (event.pointerType !== "touch" && !root.current?.querySelector(":focus-visible")) setActiveIndex(null); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setActiveIndex(null); }}>
    <div className="chart-heading"><h3 className="sr-only">{t.overview}</h3>{months.length > 12 && <span>{t.latestTwelve}</span>}
      {carried && <div className="chart-options">
        {showCarried && <span className="chart-key"><i className="key-own" />{t.onSiteKey}<i className="key-carried" />{t.fromBeforeKey}</span>}
        <label className="chart-switch"><input type="checkbox" role="switch" checked={showCarried} onChange={event => toggleCarried(event.target.checked)} />
          <span className="switch-track" aria-hidden="true" />{t.carriedToggle}</label>
      </div>}
    </div>
    <div className="chart-plot" data-dense={visibleMonths.length > 3}>
      <div className="chart-scale" aria-hidden="true">{ticks.map(value => <span key={value} style={{ bottom: `${value / ceiling * 100}%` }}>{number.format(value)} h</span>)}</div>
      <div className="chart-columns" style={{ "--column-count": Math.max(visibleMonths.length, 1), "--tooltip-left": `${((activeIndex ?? 0) + .5) / Math.max(visibleMonths.length, 1) * 100}%` } as CSSProperties}>
        <div className="chart-guides" aria-hidden="true">{ticks.map(value => <i key={value} style={{ bottom: `${value / ceiling * 100}%` }} />)}</div>
        {visibleMonths.map((month, index) => <button type="button" className="chart-column" key={month.month}
          aria-label={`${monthLabel(month.month, locale)}: ${durationText(month.minutes)}`}
          aria-describedby={activeIndex === index ? tooltipId : undefined}
          data-active={activeIndex === index} data-label={index % 3 === 0 || index === visibleMonths.length - 1}
          data-edge={index === 0 || index === visibleMonths.length - 1} data-current={month.month === currentMonth || undefined}
          onPointerMove={event => { if (event.pointerType !== "touch" && pointerMoved(event) && activeIndex !== index) setActiveIndex(index); }}
          onFocus={() => setActiveIndex(index)} onClick={() => setActiveIndex(index)}
          onKeyDown={event => {
            const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? visibleMonths.length - 1 : null;
            if (next === null) return;
            event.preventDefault();
            root.current?.querySelectorAll<HTMLButtonElement>(".chart-column")[Math.max(0, Math.min(visibleMonths.length - 1, next))]?.focus();
          }}>
          <span className="chart-bar-space" aria-hidden="true"><span className="chart-stack" style={{ height: `${(month.milliseconds / 3_600_000 + carriedOf(month.month) / 60) / ceiling * 100}%` }}>
            {carriedOf(month.month) > 0 && <span className="chart-carried" style={{ flexGrow: carriedOf(month.month) }} />}
            <span className="chart-bar" style={{ flexGrow: month.milliseconds / 60_000 }} />
            {month.month === currentMonth && activeIndex !== index && <span className="chart-value">{t.soFar(`${Math.floor((month.minutes + carriedOf(month.month)) / 60)} h`)}</span>}</span></span>
          <span className="chart-month" aria-hidden="true">{new Intl.DateTimeFormat(intlLocales[locale], { month: "short", timeZone: "UTC" }).format(new Date(`${month.month}-01T12:00:00Z`))}</span>
          <span className="chart-year" aria-hidden="true">{index === 0 || month.month.endsWith("-01") ? month.month.slice(0, 4) : "\u00a0"}</span>
        </button>)}
        {active && <div className="chart-tooltip" role="tooltip" id={tooltipId}><span>{monthLabel(active.month, locale)}</span><Duration minutes={active.minutes + activeCarried} />
          {activeCarried > 0 && <span className="chart-tooltip-detail">{t.onSite(durationText(active.minutes))}<br />{t.carriedFrom(durationText(activeCarried), previousName(active.month), activeCarried)}</span>}</div>}
      </div>
    </div>
  </div>;
}
