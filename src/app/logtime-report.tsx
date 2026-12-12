"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { intlLocales, messages, type Locale } from "@/lib/i18n";
import type { LogtimeResult } from "@/lib/user-search";
import { currentMonth } from "@/lib/period";
import type { MonthRequirement } from "@/lib/requirements";
import MonthRequirementCell from "./month-requirement";
import MonthChart from "./month-chart";
import { Duration, Icon, monthLabel } from "./ui";

export type Requirements = { byMonth: Record<string, MonthRequirement>; save: (month: string, targetMinutes: number) => boolean };

export default function LogtimeReport({ result, locale, onRefresh, requirements }: {
  result: LogtimeResult; locale: Locale; onRefresh: () => void; requirements?: Requirements;
}) {
  const t = messages[locale];
  const [activeMonth, setActiveMonth] = useState<string | null>(null);
  const [scrollState, setScrollState] = useState<"more" | "end" | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const maxTime = Math.max(1, ...result.months.map(month => month.milliseconds));
  const snapshotMonth = currentMonth(result.timeZone, new Date(result.asOf));
  const firstDate = new Intl.DateTimeFormat(intlLocales[locale], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${result.startMonth}-01T12:00:00Z`));
  const lastDate = new Intl.DateTimeFormat(intlLocales[locale], { day: "numeric", month: "long", year: "numeric", timeZone: result.timeZone }).format(new Date(result.asOf));

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const update = () => setScrollState(element.scrollHeight <= element.clientHeight + 1 ? null : element.scrollHeight - element.scrollTop - element.clientHeight < 2 ? "end" : "more");
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    element.addEventListener("scroll", update, { passive: true });
    update();
    return () => { observer.disconnect(); element.removeEventListener("scroll", update); };
  }, []);

  return <>
    <div className="report-summary">
      <section className="total-card" aria-label={t.total}><h2>{t.totalLabel}</h2><Duration minutes={result.totalMinutes} large />
        <p className="sr-only">{monthLabel(result.startMonth, locale)} {t.today}</p>
      </section>
      <div className="summary-context"><div><p>{firstDate} <span aria-hidden="true">—</span> {lastDate}</p><span>{result.months.length} {result.months.length === 1 ? t.monthCount : t.monthsCount}</span></div><button className="secondary-button refresh-button" onClick={onRefresh}><Icon name="refresh" />{t.refresh}</button></div>
    </div>
    {result.totalMilliseconds === 0 && <div className="zero-state" role="status"><Icon name="clock" /><div><h3>{t.noTime}</h3><p>{t.noTimeHint}</p></div></div>}
    <div className="report-columns">
      <MonthChart months={result.months} locale={locale} currentMonth={snapshotMonth} onActiveMonthChange={setActiveMonth}
        carried={requirements && Object.fromEntries(Object.values(requirements.byMonth).map(item => [item.month, item.carriedIn]))} />
      <section className="month-list" data-short={result.months.length <= 3} aria-labelledby="breakdown-title">
        <div className="section-heading"><h2 id="breakdown-title">{t.breakdown}</h2><span>{result.months.length} {result.months.length === 1 ? t.monthCount : t.monthsCount}</span></div>
        <div className="month-scroll" ref={scrollRef} tabIndex={0} role="region" aria-label={t.scrollMonths}>
          <table><caption className="sr-only">{t.tableCaption}</caption><thead className="sr-only"><tr><th scope="col">{t.month}</th><th scope="col">{t.connectionTime}</th></tr></thead>
            <tbody>{result.months.slice().reverse().map(month => {
              const requirement = requirements?.byMonth[month.month];
              return <tr key={month.month} data-active={month.month === activeMonth}>
                <th scope="row"><span className="month-name">{monthLabel(month.month, locale)}</span>{month.month === snapshotMonth && requirement?.status !== "inProgress" && <span className="current-month">{t.currentMonth}</span>}</th>
                <td>{requirement && requirements ? <MonthRequirementCell requirement={requirement} monthName={monthLabel(month.month, locale)} locale={locale}
                  onSave={minutes => requirements.save(month.month, minutes)} /> : <><Duration minutes={month.minutes} />
                  <div className="month-meter" aria-hidden="true"><span style={{ "--bar-width": `${month.milliseconds / maxTime * 100}%` } as CSSProperties} /></div></>}</td>
              </tr>;
            })}</tbody>
          </table>
          {result.months.length === 0 && <p className="empty">{t.empty}</p>}
        </div>
        {scrollState && <p className="scroll-hint">{scrollState === "end" ? t.scrollEnd : t.scrollMore}<Icon name="chevron" /></p>}
      </section>
    </div>
  </>;
}
