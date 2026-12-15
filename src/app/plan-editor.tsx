"use client";

import { useEffect, useState, type FormEvent } from "react";
import { intlLocales, type Locale } from "@/lib/i18n";
import { plannerCopy } from "@/lib/planner-copy";
import { WEEKDAYS, type PlanSettings } from "@/lib/planner-settings";

export function weekdayNames(locale: Locale, width: "short" | "long") {
  const format = new Intl.DateTimeFormat(intlLocales[locale], { timeZone: "UTC", weekday: width });
  // 2000-01-03 was a Monday.
  return WEEKDAYS.map(day => format.format(Date.UTC(2000, 0, day + 2)));
}

export default function PlanEditor({ settings, locale, onSave }: {
  settings: PlanSettings; locale: Locale; onSave: (settings: PlanSettings, future: boolean) => boolean;
}) {
  const t = plannerCopy[locale];
  const [hours, setHours] = useState(String(Math.floor(settings.targetMinutes / 60)));
  const [minutes, setMinutes] = useState(String(settings.targetMinutes % 60));
  const [weekdays, setWeekdays] = useState(settings.weekdays);
  const paceText = (daily?: number) => daily ? [String(Math.floor(daily / 60)), String(daily % 60)] : ["", ""];
  const [paceHours, setPaceHours] = useState(paceText(settings.dailyMinutes)[0]);
  const [paceMinutes, setPaceMinutes] = useState(paceText(settings.dailyMinutes)[1]);
  const [future, setFuture] = useState(false);
  const [feedback, setFeedback] = useState<"saved" | "temporary" | "invalidTarget" | "invalidPace" | null>(null);
  const changed = future || hours !== String(Math.floor(settings.targetMinutes / 60)) ||
    minutes !== String(settings.targetMinutes % 60) || weekdays.join() !== settings.weekdays.join() ||
    paceHours !== paceText(settings.dailyMinutes)[0] || paceMinutes !== paceText(settings.dailyMinutes)[1];
  const shortDays = weekdayNames(locale, "short"), longDays = weekdayNames(locale, "long");

  useEffect(() => {
    setHours(String(Math.floor(settings.targetMinutes / 60)));
    setMinutes(String(settings.targetMinutes % 60));
    setWeekdays(settings.weekdays);
    setPaceHours(paceText(settings.dailyMinutes)[0]);
    setPaceMinutes(paceText(settings.dailyMinutes)[1]);
  }, [settings]);

  function save(event: FormEvent) {
    event.preventDefault();
    const targetMinutes = Number(hours) * 60 + Number(minutes);
    if (!Number.isSafeInteger(targetMinutes) || targetMinutes < 0) {
      setFeedback("invalidTarget");
      return;
    }
    // An empty pace (or 0) keeps the even spread.
    if (![paceHours, paceMinutes].every(value => /^\d*$/.test(value)) || Number(paceMinutes) > 59) {
      setFeedback("invalidPace");
      return;
    }
    const dailyMinutes = Number(paceHours) * 60 + Number(paceMinutes);
    const stored = onSave({ targetMinutes, weekdays, ...(dailyMinutes > 0 ? { dailyMinutes } : {}) }, future);
    setFuture(false);
    setFeedback(stored ? "saved" : "temporary");
  }

  return <form className="plan-settings" aria-labelledby="settings-title" onSubmit={save} onChange={() => setFeedback(null)}>
    <h2 id="settings-title">{t.settings}</h2>
    <fieldset><legend>{t.target}</legend>
      <div className="plan-target">
        <label>{t.hours}<input type="number" min="0" step="1" required value={hours} onChange={e => setHours(e.target.value)} /></label>
        <label>{t.minutes}<input type="number" min="0" max="59" step="1" required value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
      </div>
    </fieldset>
    <fieldset aria-describedby="pace-hint"><legend>{t.pace}</legend>
      <div className="plan-target">
        <span className="plan-pace-field"><span aria-hidden="true">{t.hours}</span><input aria-label={t.paceHours} type="number" min="0" step="1" inputMode="numeric" value={paceHours} onChange={e => setPaceHours(e.target.value)} /></span>
        <span className="plan-pace-field"><span aria-hidden="true">{t.minutes}</span><input aria-label={t.paceMinutes} type="number" min="0" max="59" step="1" inputMode="numeric" value={paceMinutes} onChange={e => setPaceMinutes(e.target.value)} /></span>
      </div>
      <p id="pace-hint" className="plan-hint">{t.paceHint}</p>
    </fieldset>
    <fieldset><legend>{t.weekdays}</legend>
      <div className="plan-weekdays">{WEEKDAYS.map((day, i) => <label key={day}>
        <input type="checkbox" aria-label={longDays[i]} checked={weekdays.includes(day)} onChange={e => {
          setWeekdays(e.target.checked ? [...weekdays, day].sort((a, b) => a - b) : weekdays.filter(value => value !== day));
        }} />
        <span aria-hidden="true">{shortDays[i]}</span>
      </label>)}</div>
    </fieldset>
    <label className="plan-default"><input type="checkbox" checked={future} onChange={e => setFuture(e.target.checked)} />{t.future}</label>
    <button className="primary-button" type="submit">{t.save}</button>
    <p className="plan-footnote" role="status">{feedback ? t[feedback] : changed ? t.unsaved : t.local}</p>
  </form>;
}
