import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createSession } from "../../src/lib/session";

const asOf = "2026-12-15T03:00:00.000Z";
const ownHours: Record<string, number> = { "2026-08": 20, "2026-09": 150, "2026-10": 130, "2026-11": 80, "2026-12": 40 };

async function signIn(context: BrowserContext) {
  const value = await createSession({ userId: 42, login: "student42", accessToken: "fixture-token",
    expiresAt: Math.floor(Date.now() / 1000) + 3600 }, "browser-test-session-secret-at-least-32-characters");
  await context.addCookies([{ name: "logtime42_session", value, domain: "127.0.0.1", path: "/", httpOnly: true }]);
}

async function mockLogtime(page: Page, startMonth: string, todayHours = 0) {
  await page.clock.setFixedTime(new Date(asOf));
  await page.addInitScript(start => {
    localStorage.setItem("logtime42_timezone", "Asia/Bangkok");
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("logtime42_start_month", start);
      sessionStorage.setItem("seeded", "1");
    }
  }, startMonth);
  const requests: URLSearchParams[] = [];
  await page.route("**/api/logtime?**", route => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const peer = params.has("login"), start = params.get("start")!;
    const months = Object.keys(ownHours).filter(month => month >= start).map(month => {
      const minutes = (peer ? 5 : ownHours[month]) * 60;
      return { month, minutes, milliseconds: minutes * 60_000 };
    });
    const totalMinutes = months.reduce((sum, month) => sum + month.minutes, 0);
    return route.fulfill({ json: {
      user: peer ? { id: 88, login: "other-user" } : { id: 42, login: "student42" },
      startMonth: start, months, totalMinutes, totalMilliseconds: totalMinutes * 60_000, asOf,
      timeZone: params.get("timezone"), hasActiveSession: false, todayMilliseconds: peer ? 0 : todayHours * 3_600_000,
    } });
  });
  return requests;
}

test("own logtime is fetched from October 2026 but shown from the chosen month", async ({ page, context }) => {
  await signIn(context);
  const requests = await mockLogtime(page, "2026-12");
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Total", exact: true })).toContainText("40 h 00 min");
  await expect(page.locator(".month-scroll tbody tr")).toHaveCount(1);
  expect(requests.at(-1)?.get("start")).toBe("2026-10");
  expect(requests.at(-1)?.has("login")).toBe(false);

  await page.getByRole("searchbox").fill("other-user");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByRole("region", { name: "Total", exact: true })).toContainText("5 h 00 min");
  expect(requests.at(-1)?.get("start")).toBe("2026-12");
  expect(requests.at(-1)?.get("login")).toBe("other-user");
});

const row = (page: Page, month: string) => page.locator(".month-scroll tbody tr").filter({ has: page.locator(".month-name", { hasText: month }) });

async function openOwnReport(page: Page, context: BrowserContext) {
  await signIn(context);
  const requests = await mockLogtime(page, "2026-09");
  await page.goto("/");
  await expect(row(page, "September 2026")).toBeVisible();
  return requests;
}

async function changeRequirement(page: Page, month: string, hours: string, minutes = "0") {
  await page.getByRole("button", { name: `Change required hours for ${month}` }).click();
  const form = page.getByRole("form", { name: `Required hours, ${month}` });
  await form.getByLabel("Hours", { exact: true }).fill(hours);
  await form.getByLabel("Minutes", { exact: true }).fill(minutes);
  await form.getByLabel("Hours", { exact: true }).press("Enter");
}

test("each month shows its requirement and carry-over", async ({ page, context }) => {
  await openOwnReport(page, context);
  const september = row(page, "September 2026"), november = row(page, "November 2026"), december = row(page, "December 2026");
  await expect(september.locator(".requirement-badge")).toHaveAttribute("data-status", "met");
  await expect(september.locator(".requirement-count")).toContainText("150");
  await expect(september.locator(".requirement-edit")).toContainText("/ 100 h");
  await expect(september.locator(".requirement-note")).toHaveCount(0);
  await expect(november.locator(".requirement-badge")).toHaveAttribute("data-status", "met");
  await expect(november.locator(".requirement-count")).toContainText("110");
  await expect(november.locator(".requirement-note")).toHaveText("Includes 30 h from October.");
  await expect(december.locator(".requirement-badge")).toHaveAttribute("data-status", "inProgress");
  await expect(december.locator(".requirement-count")).toContainText("50");
  await expect(december.locator(".requirement-note")).toHaveText("Includes 10 h from November. 50 h to go.");
  await expect(page.locator('.chart-column[data-current="true"] .chart-value')).toHaveText("50 h so far");
  await expect(page.locator(".chart-column[data-current]")).toHaveCount(1);
  await expect(page.locator(".chart-scale > span")).toHaveText(["150 h", "125 h", "100 h", "75 h", "50 h", "25 h", "0 h"]);
  await expect(page.locator(".chart-guides > i")).toHaveCount(7);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.screenshot({ path: "test-results/design/requirements-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await december.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/design/requirements-mobile.png", fullPage: true });
  await page.getByRole("button", { name: "Français", exact: true }).click();
  await expect(row(page, "novembre 2026").locator(".requirement-note")).toHaveText("Dont 30 h reportées d’octobre.");
  await expect(row(page, "décembre 2026").locator(".requirement-note")).toHaveText("Dont 10 h reportées de novembre. Encore 50 h à faire.");
});

test("changing a past requirement updates later months and persists", async ({ page, context }) => {
  await openOwnReport(page, context);
  await changeRequirement(page, "November 2026", "85");
  await expect(row(page, "November 2026").locator(".requirement-edit")).toContainText("/ 85 h");
  await expect(row(page, "December 2026").locator(".requirement-note")).toHaveText("Includes 25 h from November. 35 h to go.");
  await expect(page.getByRole("button", { name: "Change required hours for November 2026" })).toBeFocused();
  await page.reload();
  await expect(row(page, "November 2026").locator(".requirement-edit")).toContainText("/ 85 h");
});

test("the current month's requirement is the planner's target", async ({ page, context }) => {
  await openOwnReport(page, context);
  await changeRequirement(page, "December 2026", "90");
  await expect(row(page, "December 2026").locator(".requirement-edit")).toContainText("/ 90 h");
  await page.getByRole("link", { name: "Monthly planner" }).click();
  await expect(page.getByLabel("Hours", { exact: true })).toHaveValue("90");
});

test("invalid input is refused", async ({ page, context }) => {
  await openOwnReport(page, context);
  await changeRequirement(page, "November 2026", "80", "60");
  const form = page.getByRole("form", { name: "Required hours, November 2026" });
  await expect(form.getByRole("alert")).toHaveText("Enter whole hours and minutes, with minutes between 0 and 59.");
  await form.getByLabel("Minutes", { exact: true }).fill("0");
  await form.getByLabel("Hours", { exact: true }).fill("");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("alert")).toBeVisible();
  await form.getByLabel("Hours", { exact: true }).press("Escape");
  await expect(form).toHaveCount(0);
  await expect(row(page, "November 2026").locator(".requirement-edit")).toContainText("/ 100 h");
  expect(await page.evaluate(() => localStorage.getItem("logtime42_planner_v1_42_2026-11"))).toBeNull();
});

test("without browser storage the change lasts for the visit", async ({ page, context }) => {
  await signIn(context);
  await mockLogtime(page, "2026-09");
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException("blocked", "QuotaExceededError"); }; });
  await page.goto("/");
  await changeRequirement(page, "November 2026", "85");
  await expect(row(page, "November 2026").locator(".requirement-edit")).toContainText("/ 85 h");
  await expect(row(page, "November 2026").getByRole("status")).toHaveText("Updated for this visit. Browser storage is unavailable.");
});

test("another student's logtime has no requirement lines", async ({ page, context }) => {
  await openOwnReport(page, context);
  await page.getByRole("searchbox").fill("other-user");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByRole("region", { name: "Total", exact: true })).toContainText("20 h 00 min");
  await expect(page.locator(".requirement-badge")).toHaveCount(0);
  await expect(page.locator(".requirement-note")).toHaveCount(0);
});

test("months before September 2026 show no requirement", async ({ page, context }) => {
  await signIn(context);
  await mockLogtime(page, "2026-08");
  await page.goto("/");
  await expect(row(page, "August 2026")).toBeVisible();
  await expect(row(page, "August 2026").locator(".requirement-badge")).toHaveCount(0);
  await expect(row(page, "September 2026").locator(".requirement-badge")).toHaveAttribute("data-status", "met");
});

test("the planner deducts hours carried into the current month", async ({ page, context }) => {
  const requests = await openOwnReport(page, context);
  await page.getByRole("link", { name: "Monthly planner" }).click();
  const metrics = page.locator(".plan-metrics");
  await expect(metrics.getByRole("definition").first()).toContainText("40 h 00 min");
  await expect(metrics).toContainText("From November");
  await expect(metrics).toContainText("+10 h 00 min");
  await expect(metrics.locator("div").filter({ hasText: "Left to log" })).toContainText("50 h 00 min");
  expect(requests.at(-1)?.get("start")).toBe("2026-10");
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(metrics).not.toContainText("From");
  await expect(metrics.locator("div").filter({ hasText: "Left to log" })).toContainText("100 h 00 min");
});

test("the current month keeps its in-progress label once met", async ({ page, context }) => {
  await openOwnReport(page, context);
  await expect(row(page, "December 2026").locator(".current-month")).toHaveCount(0);
  await changeRequirement(page, "December 2026", "30");
  await expect(row(page, "December 2026").locator(".requirement-badge")).toHaveAttribute("data-status", "met");
  await expect(row(page, "December 2026").locator(".current-month")).toHaveText("In progress");
});

test("the edit button reads the required hours without the slash", async ({ page, context }) => {
  await openOwnReport(page, context);
  await expect(page.getByRole("button", { name: "Change required hours for November 2026: 100 h", exact: true })).toBeVisible();
  await expect(row(page, "November 2026").locator(".requirement-edit")).toContainText("/ 100 h");
});

test("only the field with the mistake is marked invalid", async ({ page, context }) => {
  await openOwnReport(page, context);
  await changeRequirement(page, "November 2026", "80", "60");
  const form = page.getByRole("form", { name: "Required hours, November 2026" });
  await expect(form.getByLabel("Minutes", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(form.getByLabel("Hours", { exact: true })).toHaveAttribute("aria-invalid", "false");
  await form.getByLabel("Minutes", { exact: true }).fill("0");
  await form.getByLabel("Hours", { exact: true }).fill("");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByLabel("Hours", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(form.getByLabel("Minutes", { exact: true })).toHaveAttribute("aria-invalid", "false");
});

test("the chart stacks hours from the month before and can hide them", async ({ page, context }) => {
  await openOwnReport(page, context);
  const toggle = page.getByRole("switch", { name: "Carried-over hours", exact: true });
  await expect(toggle).toBeChecked();
  await expect(page.locator(".chart-carried")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "November 2026: 80 h 00 min", exact: true }).locator(".chart-carried")).toHaveCount(1);
  await page.getByRole("button", { name: "November 2026: 80 h 00 min", exact: true }).hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip.locator(".duration")).toHaveText("110 h 00 min");
  await expect(tooltip).toContainText("80 h 00 min on site");
  await expect(tooltip).toContainText("+ 30 h 00 min from October");
  await page.mouse.move(0, 0);
  await toggle.uncheck();
  await expect(page.locator(".chart-carried")).toHaveCount(0);
  await expect(page.locator('.chart-column[data-current="true"] .chart-value')).toHaveText("40 h so far");
  await page.reload();
  await expect(page.getByRole("switch", { name: "Carried-over hours", exact: true })).not.toBeChecked();
  await expect(page.locator(".chart-carried")).toHaveCount(0);
  await page.getByRole("button", { name: "Français", exact: true }).click();
  await page.getByRole("switch", { name: "Heures reportées", exact: true }).check();
  await page.getByRole("button", { name: "novembre 2026: 80 h 00 min", exact: true }).hover();
  await expect(page.getByRole("tooltip")).toContainText("+ 30 h 00 min reportées d’octobre");
  await page.getByRole("searchbox").fill("other-user");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByRole("region", { name: "Total", exact: true })).toContainText("20 h 00 min");
  await expect(page.getByRole("switch")).toHaveCount(0);
  await expect(page.locator(".chart-carried")).toHaveCount(0);
});

test("the planner follows your own pace and says when you will be done", async ({ page, context }) => {
  await openOwnReport(page, context);
  await page.getByRole("link", { name: "Monthly planner" }).click();
  await expect(page.locator(".plan-metrics")).toContainText("50 h 00 min");
  const pace = { hours: page.getByLabel("Hours per day", { exact: true }), minutes: page.getByLabel("Minutes per day", { exact: true }) };
  await expect(pace.hours).toHaveValue("");
  await pace.hours.fill("7");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page.locator(".plan-pace")).toHaveText("At 7 h a day, you’ll be done on Thursday 24 December.");
  const day = (date: string) => page.locator(".plan-day").filter({ has: page.locator(`time[datetime="${date}"]`) });
  await expect(day("2026-12-15")).toContainText("7 h 00 min");
  await expect(day("2026-12-24")).toContainText("1 h 00 min");
  await expect(day("2026-12-25")).toContainText("Done");
  await page.reload();
  await expect(pace.hours).toHaveValue("7");
  await expect(page.locator(".plan-pace")).toHaveText("At 7 h a day, you’ll be done on Thursday 24 December.");
  await pace.hours.fill("2");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page.locator(".plan-pace")).toHaveText("At 2 h a day, you’ll still be 24 h short on Thursday 31 December.");
  await pace.hours.fill("1");
  await pace.minutes.fill("60");
  await page.getByRole("button", { name: "Save plan" }).click();
  // Like the required-hours fields, the browser refuses minutes above 59 before anything is saved.
  expect(await pace.minutes.evaluate(input => (input as HTMLInputElement).validity.valid)).toBe(false);
  await expect(page.locator(".plan-pace")).toHaveText("At 2 h a day, you’ll still be 24 h short on Thursday 31 December.");
  await pace.hours.fill("");
  await pace.minutes.fill("");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page.locator(".plan-pace")).toHaveCount(0);
  await expect(day("2026-12-25")).not.toContainText("Done");
  await page.getByRole("button", { name: "Français", exact: true }).click();
  await page.getByLabel("Heures par jour", { exact: true }).fill("7");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator(".plan-pace")).toHaveText("À 7 h par jour, tu auras fini le jeudi 24 décembre.");
});

test("today's plan is your pace minus what you already logged today", async ({ page, context }) => {
  await signIn(context);
  await mockLogtime(page, "2026-09", 5);
  await page.goto("/?view=planner");
  await page.getByLabel("Hours per day", { exact: true }).fill("7");
  await page.getByRole("button", { name: "Save plan" }).click();
  const day = (date: string) => page.locator(".plan-day").filter({ has: page.locator(`time[datetime="${date}"]`) });
  await expect(day("2026-12-15")).toContainText("2 h 00 min");
  await expect(day("2026-12-16")).toContainText("7 h 00 min");
  await expect(day("2026-12-24")).toContainText("6 h 00 min");
  await expect(page.locator(".plan-pace")).toHaveText("At 7 h a day, you’ll be done on Thursday 24 December.");
});
