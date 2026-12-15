import { useMemo } from "react";
import { intlLocales, messages, type Locale } from "@/lib/i18n";
import { adjacentMonth, buildSchedule } from "@/lib/planner";
import { plannerCopy } from "@/lib/planner-copy";
import type { PlanSettings } from "@/lib/planner-settings";
import { weekdayNames } from "./plan-editor";
import { Duration, Icon } from "./ui";

const hoursText = (minutes: number) => `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")} min` : ""}`;

export default function PlanSchedule({ locale, month, settings, recorded, carriedIn = 0, loggedToday = 0, timeZone, now, asOf, onRefresh }: {
  locale: Locale; month: string; settings: PlanSettings; recorded: number; carriedIn?: number; loggedToday?: number; timeZone: string; now: Date;
  asOf?: string; onRefresh: () => void;
}) {
  const t = plannerCopy[locale], common = messages[locale];
  const plan = useMemo(() => buildSchedule(month, settings, recorded + carriedIn, timeZone, now, loggedToday), [month, settings, recorded, carriedIn, loggedToday, timeZone, now]);
  const previous = new Intl.DateTimeFormat(intlLocales[locale], { month: "long", timeZone: "UTC" }).format(new Date(`${adjacentMonth(month, -1)}-01T12:00:00Z`));
  const weekdays = weekdayNames(locale, "short");
  const longDate = new Intl.DateTimeFormat(intlLocales[locale], { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const lastDay = plan.weeks.at(-1)?.at(-1)?.date ?? `${month}-01`;
  const dateFormat = new Intl.DateTimeFormat(intlLocales[locale], { day: "numeric", month: "short", timeZone: "UTC" });
  const timeFormat = new Intl.DateTimeFormat(intlLocales[locale], { timeZone, dateStyle: "short", timeStyle: "short" });
  return <div className="plan-output">
    <div className="plan-progress">
      <dl className="plan-metrics">
        <div><dt>{t.recorded}</dt><dd><Duration minutes={recorded} /></dd></div>
        {carriedIn > 0 && <div><dt>{t.fromMonth(previous)}</dt><dd><span className="plan-plus">+</span><Duration minutes={carriedIn} /></dd></div>}
        <div><dt>{t.remaining}</dt><dd><Duration minutes={plan.remaining} /></dd></div>
        <div><dt>{t.daysLeft}</dt><dd>{plan.campusDays}</dd></div>
      </dl>
      {settings.targetMinutes > 0 && <progress aria-label={t.target} max={settings.targetMinutes} value={Math.min(recorded + carriedIn, settings.targetMinutes)} />}
      {asOf && <div className="plan-snapshot"><span>{common.updated} <time dateTime={asOf}>{timeFormat.format(new Date(asOf))}</time></span>
        <button className="text-button" type="button" onClick={onRefresh}><Icon name="refresh" />{common.refresh}</button></div>}
    </div>
    <section className="plan-calendar" aria-labelledby="schedule-title">
      <div className="plan-calendar-heading"><div><h2 id="schedule-title">{t.schedule}</h2><p>{t.scheduleHint}</p></div><span><Icon name="globe" />{timeZone.replaceAll("_", " ")}</span></div>
      {plan.remaining === 0 && <p className="plan-note" role="status">{settings.targetMinutes === 0 ? t.noTarget : t.met}</p>}
      {settings.dailyMinutes && plan.remaining > 0 ? <p className={`plan-note plan-pace${plan.finish ? "" : " warning"}`} role="status">
        {plan.finish ? t.doneOn(hoursText(settings.dailyMinutes), longDate.format(new Date(`${plan.finish}T12:00:00Z`)))
          : t.shortAtPace(hoursText(settings.dailyMinutes), hoursText(plan.unallocated), longDate.format(new Date(`${lastDay}T12:00:00Z`)))}</p>
        : plan.unallocated > 0 && <p className="plan-note warning" role="status"><Duration minutes={plan.unallocated} /> {t.noRoom}</p>}
      <div className="plan-week-labels" aria-hidden="true"><span>{t.weeklyTotal}</span><div>{weekdays.map(day => <span key={day}>{day}</span>)}</div></div>
      {plan.weeks.map(week => {
        const first = week[0], last = week[week.length - 1];
        const range = dateFormat.formatRange(new Date(first.date), new Date(last.date));
        return <section className="plan-week" key={first.date} aria-label={`${t.week} · ${range}`}>
          <div className="plan-week-total"><h3>{range}</h3><span className="sr-only">{t.weeklyTotal}</span><Duration minutes={week.reduce((sum, day) => sum + day.minutes, 0)} /></div>
          <ul className="plan-dates">{week.map(day => <li key={day.date} className={`plan-day ${day.kind}`} style={{ gridColumn: day.weekday }}>
            <time dateTime={day.date} aria-current={day.today ? "date" : undefined}><span className="plan-cell-weekday">{weekdays[day.weekday - 1]} </span>{day.day}{day.today && <span className="sr-only"> ({t.today})</span>}</time>
            {day.kind === "campus" ? <Duration minutes={day.minutes} /> : <span className="plan-rest">{day.kind === "off" ? t.off : day.kind === "done" ? t.doneDay : t.past}</span>}
          </li>)}</ul>
        </section>;
      })}
    </section>
  </div>;
}
