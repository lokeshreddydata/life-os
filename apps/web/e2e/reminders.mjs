/**
 * Phase 6 browser test: reminders, quiet hours, Health Connect card and the
 * Content Security Policy. Same setup as smoke.mjs, then:
 *   pnpm --filter @lifeos/web test:e2e:reminders
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SCREENSHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const email = `e2e-remind-${Date.now()}@example.com`;
const TZ = "Asia/Kolkata";

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: TZ });
const page = await ctx.newPage();
const errors = [];
const cspViolations = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => /Content Security Policy|Refused to (execute|load|apply|connect)/i.test(m.text()) && cspViolations.push(m.text()));
const shot = async (name, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const step = (msg) => console.log(`✓ ${msg}`);

await page.goto(`${BASE}/signup`);
await page.getByLabel("What should we call you?").fill("Reminder Tester");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill("correct-horse-battery");
await page.getByRole("button", { name: "Create account" }).click();
await page.waitForURL(/\/onboarding/);
for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Open my dashboard" }).click();
await page.waitForURL(/\/dashboard/);
step("account onboarded");

// 1. Security headers and CSP with a fresh nonce per request.
const r1 = await page.request.get(`${BASE}/dashboard`);
const r2 = await page.request.get(`${BASE}/dashboard`);
const csp1 = r1.headers()["content-security-policy"];
const csp2 = r2.headers()["content-security-policy"];
assert.match(csp1, /script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
assert.match(csp1, /frame-ancestors 'none'/);
assert.match(csp1, /object-src 'none'/);
assert.doesNotMatch(csp1, /unsafe-eval/, "no unsafe-eval in production");
assert.notEqual(csp1.match(/nonce-([^']+)/)[1], csp2.match(/nonce-([^']+)/)[1], "nonce changes per request");
const html = await r1.text();
const nonce = csp1.match(/nonce-([^']+)/)[1];
assert.ok(html.includes(`nonce="${nonce}"`), "inline scripts carry the nonce");
assert.equal(r1.headers()["x-frame-options"], "DENY");
assert.match(r1.headers()["strict-transport-security"], /max-age=\d+/);
assert.equal(r1.headers()["x-powered-by"], undefined);
step("CSP with per-request nonce and security headers");

// 2. Notification settings.
await page.getByRole("link", { name: "Reminders" }).first().click();
await page.waitForURL(/\/reminders/);
await page.getByText("Reminders to your phone are off.").waitFor();
await page.getByText("Not connected").waitFor();
await page.getByLabel("Quiet from").fill("22:00");
await page.getByRole("button", { name: "Save notification settings" }).click();
await page.getByText("Set both a start and an end for quiet hours, or neither").waitFor();
await page.getByLabel("Send reminders to my phone").check();
await page.getByLabel("Quiet until").fill("07:00");
await page.getByLabel("At most this many a day").fill("4");
await page.getByRole("button", { name: "Save notification settings" }).click();
await page.getByText("Saved. Your phone picks this up next time LIFEOS opens.").waitFor();
await page.getByText("Nothing scheduled. Add a reminder or a habit reminder.").waitFor();
step("notification settings validated and saved");

// 3. Reminders: a repeating water reminder and one inside quiet hours.
await page.getByLabel("Type").selectOption("water");
await page.getByLabel("Time", { exact: true }).fill("08:00");
await page.getByLabel("Repeat during the day").check();
await page.getByLabel("Until", { exact: true }).fill("07:00");
await page.getByRole("button", { name: "Add reminder" }).click();
await page.getByText("End time must be after the start time").waitFor();
await page.getByLabel("Every (minutes)").fill("120");
await page.getByLabel("Until", { exact: true }).fill("20:00");
await page.getByRole("button", { name: "Add reminder" }).click();
const list = page.getByRole("list", { name: "Reminders", exact: true });
await list.getByText("Every day, every 120 min 08:00–20:00").waitFor();
await page.getByLabel("Type").selectOption("sleep");
await page.getByLabel("Time", { exact: true }).fill("22:30");
await page.getByRole("button", { name: "Mon" }).click(); // turn Monday off
await page.getByRole("button", { name: "Add reminder" }).click();
await list.getByText("Tue, Wed, Thu, Fri, Sat, Sun at 22:30").waitFor();
const upcoming = page.getByRole("list", { name: "Upcoming reminders" });
await upcoming.getByText("Water").first().waitFor();
assert.equal(await upcoming.getByText("Wind down for sleep").count(), 0, "quiet hours skip the 22:30 reminder");
const perDay = await upcoming.locator("li").allInnerTexts();
const counts = {};
for (const t of perDay) counts[t.split("\n").at(-1).split(",")[0]] = (counts[t.split("\n").at(-1).split(",")[0]] ?? 0) + 1;
assert.ok(Object.values(counts).every((n) => n <= 4), `at most 4 a day: ${JSON.stringify(counts)}`);
await shot("p6-01-reminders");
step("reminders added; quiet hours and daily limit applied to the plan");

// 4. Turning one off and deleting.
await page.getByRole("switch", { name: "Water on" }).uncheck();
await page.getByText("Nothing scheduled. Add a reminder or a habit reminder.").waitFor();
await page.getByRole("button", { name: "Delete reminder Water" }).click();
await page.getByRole("button", { name: "Delete", exact: true }).click();
await list.getByText("Water").waitFor({ state: "detached" });
step("reminder turned off and deleted");

// 5. Habit reminder shows up.
await page.goto(`${BASE}/habits?new=1`);
await page.getByLabel("Name").fill("Stretch");
await page.getByLabel("Reminder").check();
await page.getByLabel("Time").fill("12:00");
await page.getByRole("button", { name: "Create habit" }).click();
await page.getByText("Stretch").first().waitFor();
await page.goto(`${BASE}/reminders`);
await page.getByText("Stretch").first().waitFor();
await upcoming.getByText("Stretch").first().waitFor();
step("habit reminders listed and planned");

// 6. No CSP violations on the heavier pages (charts, AI, records, settings).
for (const path of ["/dashboard", "/analytics", "/health/weight", "/ai", "/records", "/settings", "/habits"]) {
  await page.goto(`${BASE}${path}`);
  await page.waitForLoadState("networkidle");
}
await page.goto(`${BASE}/settings`);
await page.getByText("Theme").first().waitFor();
assert.deepEqual(cspViolations, [], "no Content Security Policy violations");
step("pages render and hydrate under the CSP");

// 7. Phone layout.
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: TZ, isMobile: true });
await phone.addCookies(await ctx.cookies());
const m = await phone.newPage();
m.on("pageerror", (e) => errors.push(e.message));
await m.goto(`${BASE}/reminders`);
await m.getByText("Coming up").waitFor();
assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "no horizontal scroll on a phone");
await shot("p6-02-mobile", m);
step("reminders page fits a phone");

assert.deepEqual(errors, [], "no page errors");
await browser.close();
console.log(`\nPhase 6 reminders e2e passed (${email}).`);
