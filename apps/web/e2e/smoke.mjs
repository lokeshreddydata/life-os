/**
 * Browser smoke test for the LIFEOS web app against a running local stack.
 *   pnpm db:start && pnpm build:web && pnpm --filter @lifeos/web start
 *   pnpm --filter @lifeos/web test:e2e
 * Env: BASE_URL (default http://localhost:3000), CHROME_PATH (optional),
 *      SCREENSHOT_DIR (optional, saves screenshots).
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SCREENSHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const email = `e2e-${Date.now()}@example.com`;
const password = "correct-horse-battery";

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: "Asia/Kolkata" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const step = (msg) => console.log(`✓ ${msg}`);

// 1. Signed-out users are redirected to login.
await page.goto(`${BASE}/dashboard`);
await page.waitForURL(/\/login/);
step("redirects signed-out users to /login");

// 2. Validation errors on sign-up.
await page.goto(`${BASE}/signup`);
await page.getByRole("button", { name: "Create account" }).click();
await page.getByText("Tell us what to call you").waitFor();
step("sign-up validates input");

// 3. Sign up → onboarding.
await page.getByLabel("What should we call you?").fill("Lokesh");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill(password);
await shot("01-signup");
await page.getByRole("button", { name: "Create account" }).click();
await page.waitForURL(/\/onboarding/);
step("sign-up creates the account and opens onboarding");

// 4. Onboarding.
await page.getByRole("button", { name: "Continue" }).click();
await page.getByLabel("Height (cm)").fill("175");
await page.getByLabel(/Current weight/).fill("72.5");
await shot("02-onboarding-body");
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Move more daily" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Read 10 pages" }).click();
await page.getByRole("button", { name: "10-minute walk" }).click();
await page.getByRole("button", { name: "Open my dashboard" }).click();
await page.waitForURL(/\/dashboard/);
step("onboarding saves profile, first weight and starter habits");

// 5. Dashboard shows real data only.
await page.getByText("Today's habits").waitFor();
const body = await page.textContent("main");
assert.match(body, /Good (morning|afternoon|evening|night), Lokesh/);
assert.match(body, /72\.5/); // weight from onboarding
assert.match(body, /23\.7/); // BMI = 72.5 / 1.75²
assert.match(body, /Read 10 pages/);
assert.match(body, /Not enough data yet/); // no habit logged yet → no score
await shot("03-dashboard-fresh");
step("dashboard shows greeting, weight, BMI, habits; score withheld without data");

// 6. Log a habit, water, sleep and mood.
await page.getByRole("button", { name: "Mark Read 10 pages done" }).click();
await page.getByRole("button", { name: "Mark Read 10 pages not done" }).waitFor();
await page.getByRole("button", { name: "+500 ml" }).click();
await page.getByText("Saved.").waitFor();
await page.getByRole("tab", { name: "Sleep" }).click();
await page.getByLabel("Bedtime").fill("23:30");
await page.getByLabel("Woke up").fill("07:00");
await page.getByRole("button", { name: "Save sleep" }).click();
await page.getByText("Saved.").waitFor();
await page.getByRole("tab", { name: "Mood" }).click();
await page.getByRole("radio", { name: /Good/ }).click();
await page.getByRole("button", { name: "Save check-in" }).click();
await page.getByText("Saved.").waitFor();
await page.reload();
await page.getByText("Today's habits").waitFor();
const after = await page.textContent("main");
assert.match(after, /7h 30m/);
assert.match(after, /500 ml/);
assert.match(after, /4\/5/);
assert.doesNotMatch(after, /Not enough data yet/);
await shot("04-dashboard-logged");
step("habit, water, sleep (across midnight) and mood logs persist and update the score");

// 7. Habits page: create, duplicate guard, edit.
await page.goto(`${BASE}/habits`);
await page.getByRole("button", { name: "New habit" }).click();
await page.getByLabel("Name").fill("Gym");
await page.getByLabel("Category").selectOption("fitness");
await page.getByLabel("Frequency").selectOption("weekdays");
await page.getByRole("button", { name: "Create habit" }).click();
await page.getByRole("dialog").waitFor({ state: "hidden" });
await page.getByText("Gym", { exact: true }).waitFor();
await page.getByRole("button", { name: "New habit" }).click();
await page.getByLabel("Name").fill("gym");
await page.getByRole("button", { name: "Create habit" }).click();
await page.getByText("You already have an active habit with this name.").waitFor();
await page.keyboard.press("Escape");
await shot("05-habits");
step("habits: create with weekday schedule, duplicate names rejected");

// 8. Dark theme + mobile layout.
await page.goto(`${BASE}/dashboard`);
await page.evaluate(() => localStorage.setItem("lifeos-theme", "dark"));
await page.reload();
assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), true);
await shot("06-dashboard-dark");
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await ctx.storageState() });
const m = await mobile.newPage();
await m.goto(`${BASE}/dashboard`);
await m.getByRole("navigation", { name: "Main" }).getByText("Habits").waitFor();
await shot("07-dashboard-mobile", m);
step("dark theme and mobile tab bar render");

// 9. Settings: export, sign out, password reset request.
await page.goto(`${BASE}/settings`);
const res = await page.request.get(`${BASE}/settings/export`);
assert.equal(res.status(), 200);
const exported = await res.json();
assert.equal(exported.habits.length, 3);
assert.equal(exported.health_metrics.length, 1);
step("data export returns only this user's rows");
await page.getByRole("button", { name: "Sign out" }).first().click();
await page.waitForURL(/\/login/);
await page.goto(`${BASE}/forgot-password`);
await page.getByLabel("Email").fill(email);
await page.getByRole("button", { name: "Send reset link" }).click();
await page.getByText(/a reset link is on its way/).waitFor();
step("sign out and password reset request work");

// 10. Sign back in (session persistence).
await page.goto(`${BASE}/login`);
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(/\/dashboard/);
step("sign in returns to the dashboard");

assert.deepEqual(errors, [], `Page errors: ${errors.join("\n")}`);
await browser.close();
console.log(`\nAll web smoke checks passed (${email}).`);
