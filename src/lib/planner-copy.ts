const en = {
  target: "Required hours", hours: "Hours", minutes: "Minutes", weekdays: "Campus days",
  settings: "Plan settings", future: "Use for future months too", save: "Save plan",
  local: "Plans are stored for your account in this browser.", unsaved: "Save your changes to update the schedule.", saved: "Plan saved.", temporary: "Plan updated for this visit. Browser storage is unavailable.",
  invalidTarget: "Enter whole hours and minutes, with minutes between 0 and 59.",
  pace: "Hours per day", paceHours: "Hours per day", paceMinutes: "Minutes per day", paceHint: "Leave empty to spread the hours left evenly.",
  invalidPace: "Enter whole hours and minutes per day, with minutes between 0 and 59.", doneDay: "Done",
  doneOn: (rate: string, date: string) => `At ${rate} a day, you’ll be done on ${date}.`,
  shortAtPace: (rate: string, short: string, date: string) => `At ${rate} a day, you’ll still be ${short} short on ${date}.`,
  previous: "Previous month", next: "Next month", thisMonth: "This month",
  recorded: "Logged at 42", fromMonth: (month: string) => `From ${month}`, remaining: "Left to log", daysLeft: "Campus days left",
  schedule: "Weekly schedule", week: "Week", weeklyTotal: "Week total", today: "Today", off: "Day off", past: "Past",
  scheduleHint: "Hours to log on each campus day.", met: "You’ve logged the required hours for this month.",
  noTarget: "Set your required hours to plan this month.", noRoom: "left unscheduled. Select more campus days or lower the required hours.",
};
const fr: typeof en = {
  target: "Heures requises", hours: "Heures", minutes: "Minutes", weekdays: "Jours au campus",
  settings: "Réglages du planning", future: "Appliquer aussi aux mois suivants", save: "Enregistrer",
  local: "Ton planning est conservé dans ce navigateur pour ton compte.", unsaved: "Enregistre tes changements pour actualiser le planning.", saved: "Planning enregistré.", temporary: "Planning mis à jour pour cette visite. Le stockage du navigateur est indisponible.",
  invalidTarget: "Saisis des heures et des minutes entières, avec des minutes comprises entre 0 et 59.",
  pace: "Heures par jour", paceHours: "Heures par jour", paceMinutes: "Minutes par jour", paceHint: "Laisse vide pour répartir les heures restantes sur tes jours.",
  invalidPace: "Saisis des heures et des minutes entières par jour, avec des minutes comprises entre 0 et 59.", doneDay: "Terminé",
  doneOn: (rate: string, date: string) => `À ${rate} par jour, tu auras fini le ${date}.`,
  shortAtPace: (rate: string, short: string, date: string) => `À ${rate} par jour, il te manquera encore ${short} le ${date}.`,
  previous: "Mois précédent", next: "Mois suivant", thisMonth: "Ce mois-ci",
  recorded: "Déjà enregistré à 42", fromMonth: (month: string) => `Report ${/^[aeiou]/.test(month) ? "d’" : "de "}${month}`, remaining: "Temps restant", daysLeft: "Jours au campus restants",
  schedule: "Planning par semaine", week: "Semaine", weeklyTotal: "Total semaine", today: "Aujourd’hui", off: "Repos", past: "Passé",
  scheduleHint: "Heures à effectuer chaque jour de présence.", met: "Tu as effectué les heures requises ce mois-ci.",
  noTarget: "Indique tes heures requises pour planifier ce mois.", noRoom: "à répartir. Ajoute des jours de présence ou réduis les heures requises.",
};

export const plannerCopy = { en, fr };
