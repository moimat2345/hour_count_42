import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createSession } from "../../src/lib/session";

async function signIn(context: BrowserContext) {
  const session = await createSession({ userId: 42, login: "testuser", accessToken: "fake-browser-token",
    expiresAt: Math.floor(Date.now() / 1000) + 3600 }, "browser-test-session-secret-at-least-32-characters");
  await context.addCookies([{ name: "logtime42_session", value: session, domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" }]);
}

function fixture(timeZone: string, startMonth = "2024-01", zero = false) {
  const months = Array.from({ length: 35 }, (_, index) => {
    const month = new Date(Date.UTC(2024, index, 1)).toISOString().slice(0, 7);
    const minutes = zero ? 0 : index === 34 ? 59 : 6000 + (index * 251) % 10000;
    return { month, minutes, milliseconds: minutes * 60000 };
  }).filter(month => month.month >= startMonth);
  const totalMinutes = months.reduce((sum, month) => sum + month.minutes, 0);
  return { user: { id: 42, login: "testuser" }, startMonth, totalMinutes, totalMilliseconds: totalMinutes * 60000,
    months, timeZone, asOf: "2026-11-30T12:00:00.000Z", hasActiveSession: false };
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const clipped = await page.locator(".total-duration .duration-part, tbody .duration, .calculation-note, .search-controls").evaluateAll(elements => elements.filter(element => {
    const rect = element.getBoundingClientRect();
    return rect.left < 0 || rect.right > window.innerWidth + 1;
  }).map(element => element.textContent));
  expect(clipped).toEqual([]);
}

test("renders a long history in both appearances and languages without overlapping month labels", async ({ page, context }) => {
  const browserErrors: string[] = [];
  page.on("pageerror", error => browserErrors.push(error.message));
  await signIn(context);
  await page.addInitScript(() => localStorage.setItem("logtime42_start_month", "2024-01"));
  await page.route("**/api/logtime?**", route => {
    const params = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: fixture(params.get("timezone")!, params.get("start")!) });
  });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Total", exact: true })).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await noOverflow(page);
      const labels = await page.locator(".chart-month").evaluateAll(elements => elements.filter(element => getComputedStyle(element).visibility !== "hidden").map(element => {
        const rect = element.getBoundingClientRect(); return { left: rect.left, right: rect.right };
      }));
      expect(labels.every((label, index) => index === 0 || label.left >= labels[index - 1].right)).toBe(true);
      await page.screenshot({ path: `test-results/design/history-${colorScheme}-${width}.png`, fullPage: width === 1440 ? false : width === 390 });
    }
  }
  await page.getByRole("button", { name: "Français", exact: true }).click();
  await page.setViewportSize({ width: 320, height: 1000 });
  await expect(page.getByRole("row", { name: /novembre 2026/ })).toContainText("0 h 59 min");
  await noOverflow(page);
  await page.screenshot({ path: "test-results/design/history-fr-dark-320.png" });
  await page.getByText("Comment c’est calculé ?", { exact: true }).click();
  await page.evaluate(() => document.documentElement.style.fontSize = "200%");
  await noOverflow(page);
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 1200 });
    await noOverflow(page);
    await expect(page.getByRole("row", { name: /novembre 2026/ })).toContainText("0 h 59 min");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/design/large-text-${width}.png` });
  }
  await page.setViewportSize({ width: 320, height: 1200 });
  await page.getByLabel("Année de départ", { exact: true }).selectOption("2026");
  await page.getByLabel("Mois de départ", { exact: true }).selectOption("06");
  await expect(page.locator(".chart-column")).toHaveCount(6);
  const labels = await page.locator(".chart-month").evaluateAll(elements => elements.filter(element => getComputedStyle(element).visibility !== "hidden").map(element => {
    const rect = element.getBoundingClientRect(); return { left: rect.left, right: rect.right };
  }));
  expect(labels.every((label, index) => index === 0 || label.left >= labels[index - 1].right)).toBe(true);
  expect(browserErrors).toEqual([]);
});

test("provides immediate loading feedback, actionable errors and an honest zero state", async ({ page, context }) => {
  await signIn(context);
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/logtime?**", async route => {
    await wait;
    await route.fulfill({ status: 403, json: { code: "forbidden" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("status")).toContainText("Fetching sessions");
  await expect(page.locator(".spinner")).toHaveCSS("animation-name", "none");
  await expect(page.getByLabel("Starting month", { exact: true })).toBeEnabled();
  await page.screenshot({ path: "test-results/design/loading-dark.png", fullPage: true });
  release();
  await expect(page.locator(".dashboard").getByRole("alert")).toContainText("42 does not allow access");
  await expect(page.getByRole("region", { name: "Total", exact: true })).toHaveCount(0);
  await page.screenshot({ path: "test-results/design/error-dark.png" });
  await page.unroute("**/api/logtime?**");
  await page.route("**/api/logtime?**", route => {
    const params = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: fixture(params.get("timezone")!, params.get("start")!, true) });
  });
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("region", { name: "Total", exact: true })).toContainText("0 h 00 min");
  await expect(page.getByRole("status")).toContainText("No time recorded yet");
  await page.locator(".chart-column").first().hover();
  await expect(page.getByRole("tooltip")).toContainText("0 h 00 min");
  await page.screenshot({ path: "test-results/design/zero-dark.png" });
});

test("sign-in remains keyboard accessible with a clearly labelled sample preview", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Sign in with 42" })).toBeFocused();
  await expect(page.getByText("Sample data", { exact: true })).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await noOverflow(page);
      await page.screenshot({ path: `test-results/design/login-${colorScheme}-${width}.png`, fullPage: true });
    }
  }
});

test("shows exact hover and keyboard values while the yearly month list scrolls independently", async ({ page, context }) => {
  await signIn(context);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.addInitScript(() => localStorage.setItem("logtime42_start_month", "2025-12"));
  let requests = 0;
  await page.route("**/api/logtime?**", route => {
    requests++;
    const params = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: fixture(params.get("timezone")!, params.get("start")!) });
  });
  await page.goto("/");
  await expect(page.locator(".chart-column")).toHaveCount(12);
  await expect(page.locator("tbody tr")).toHaveCount(12);
  await expect(page.locator("tbody tr").first()).toContainText("November 2026");
  const total = await page.locator(".total-duration").innerText();
  const requestCount = requests;
  const october = page.getByRole("button", { name: "October 2026: 238 h 03 min", exact: true });
  await october.hover();
  await expect(page.getByRole("tooltip")).toContainText("October 2026");
  await expect(page.getByRole("tooltip")).toContainText("238 h 03 min");
  await page.getByRole("tooltip").hover();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  const november = page.getByRole("button", { name: "November 2026: 0 h 59 min", exact: true });
  await november.focus();
  await expect(page.getByRole("tooltip")).toContainText("0 h 59 min");
  await page.keyboard.press("Home");
  await expect(page.locator(".chart-column").first()).toBeFocused();
  await expect(page.getByRole("tooltip")).toContainText("December 2025");
  await page.keyboard.press("End");
  await expect(november).toBeFocused();
  const tooltip = await page.getByRole("tooltip").boundingBox();
  const plot = await page.locator(".chart-plot").boundingBox();
  expect(tooltip!.x).toBeGreaterThanOrEqual(plot!.x);
  expect(tooltip!.x + tooltip!.width).toBeLessThanOrEqual(plot!.x + plot!.width + 1);
  await page.keyboard.press("Escape");
  await expect(november).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.locator(".month-scroll").hover();
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => page.locator(".month-scroll").evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(page.getByRole("row", { name: /December 2025/ })).toBeInViewport();
  expect((await page.locator(".chart-plot").boundingBox())!.y).toBe(plot!.y);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.locator(".total-duration").innerText()).toBe(total);
  expect(requests).toBe(requestCount);
  await page.getByRole("button", { name: "Français", exact: true }).click();
  await page.locator(".chart-column").last().hover();
  await expect(page.getByRole("tooltip")).toContainText("novembre 2026");
  await expect(page.getByRole("tooltip")).toContainText("0 h 59 min");
  await page.screenshot({ path: "test-results/design/version-c-year-fr.png", fullPage: true });
});

test("reveals a month's exact minutes on touch and dismisses the value outside the chart", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await signIn(context);
  await page.route("**/api/logtime?**", route => {
    const params = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: fixture(params.get("timezone")!, params.get("start")!) });
  });
  await page.goto("http://127.0.0.1:3100/");
  await page.getByRole("button", { name: "November 2026: 0 h 59 min", exact: true }).tap();
  await expect(page.getByRole("tooltip")).toContainText("0 h 59 min");
  await page.locator(".section-heading").tap();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await noOverflow(page);
  await context.close();
});

test("a resting mouse does not take over the month chosen with the keyboard", async ({ page, context }) => {
  await signIn(context);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.addInitScript(() => localStorage.setItem("logtime42_start_month", "2025-12"));
  await page.route("**/api/logtime?**", route => {
    const params = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: fixture(params.get("timezone")!, params.get("start")!) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "November 2026: 0 h 59 min", exact: true }).focus();
  const box = (await page.getByRole("tooltip").boundingBox())!;
  // The pointer rests where the tooltip is; when the tooltip moves away, a column ends up under it without any movement.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.press("Home");
  await expect(page.locator(".chart-column").first()).toBeFocused();
  await page.waitForTimeout(300);
  await expect(page.getByRole("tooltip")).toContainText("December 2025");
});
