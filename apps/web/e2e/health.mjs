/**
 * Phase 2 browser test: health hub, sleep, hydration, weight and mood pages.
 * Same setup as smoke.mjs (local Supabase + `next start`), then:
 *   pnpm --filter @lifeos/web test:e2e:health
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SCREENSHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const email = `e2e-health-${Date.now()}@example.com`;
const password = "correct-horse-battery";
const TZ = "Asia/Kolkata";

const localDate = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: TZ });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const step = (msg) => console.log(`✓ ${msg}`);
const stat = (label) => page.locator(".rounded-xl", { has: page.getByText(label, { exact: true }) }).first();

// Account + onboarding (metric, 175 cm, 72.5 kg).
await page.goto(`${BASE}/signup`);
await page.getByLabel("What should we call you?").fill("Health Tester");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: "Create account" }).click();
await page.waitForURL(/\/onboarding/);
await page.getByRole("button", { name: "Continue" }).click();
await page.getByLabel("Height (cm)").fill("175");
await page.getByLabel(/Current weight/).fill("72.5");
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Open my dashboard" }).click();
await page.waitForURL(/\/dashboard/);
step("new account onboarded");

// 1. Hub with almost no data: empty states, no invented numbers.
await page.getByRole("link", { name: "Health", exact: true }).first().click();
await page.waitForURL(/\/health$/);
await page.getByText("Log a night of sleep to see your pattern.").waitFor();
await page.getByText("Add a glass of water to start.").waitFor();
await page.getByText("A daily check-in takes a few seconds.").waitFor();
await page.getByText("72.5 kg").first().waitFor(); // weight from onboarding
await shot("p2-01-hub-empty");
step("health hub shows empty states and only the onboarding weight");

// 2. Weight: backdated + today, change and 7-day average.
await page.goto(`${BASE}/health/weight`);
await page.getByLabel("Weight (kg)").fill("73.4");
await page.getByLabel("Date", { exact: true }).fill(localDate(-10));
await page.getByRole("button", { name: "Add weight" }).click();
await page.getByText("Weight saved.").waitFor();
await page.getByLabel("Weight (kg)").fill("72.1");
await page.getByLabel("Date", { exact: true }).fill(localDate(0));
await page.getByRole("button", { name: "Add weight" }).click();
await page.waitForFunction(() => document.body.innerText.includes("-1.3 kg"));
assert.equal(await page.locator("li", { hasText: "kg" }).count(), 3, "three measurements listed (onboarding, backdated, today)");
await page.locator(".recharts-surface").first().waitFor();
await shot("p2-02-weight");
step("weight: backdated entry, change over range (-1.3 kg) and trend chart");

// 3. Sleep: two nights, one crossing midnight; then delete one.
await page.goto(`${BASE}/health/sleep`);
await page.getByLabel("Morning of").fill(localDate(0));
await page.getByLabel("Bedtime").fill("23:30");
await page.getByLabel("Woke up").fill("07:00");
await page.getByLabel("Quality").selectOption("4");
await page.getByRole("button", { name: "Add sleep" }).click();
await page.getByText("Sleep saved.").waitFor();
await page.getByLabel("Morning of").fill(localDate(-1));
await page.getByLabel("Bedtime").fill("00:30");
await page.getByLabel("Woke up").fill("07:00");
await page.getByRole("button", { name: "Add sleep" }).click();
await page.waitForFunction(() => document.body.innerText.includes("2 of 30 nights logged"));
await stat("Average sleep").getByText("7h", { exact: true }).waitFor(); // (7h30 + 6h30) / 2
await shot("p2-03-sleep");
const sleepRows = page.locator("li", { hasText: "6h 30m" });
await sleepRows.getByRole("button", { name: /Delete entry/ }).click();
await sleepRows.getByRole("button", { name: "Delete", exact: true }).click();
await page.waitForFunction(() => document.body.innerText.includes("1 of 30 nights logged"));
await stat("Average sleep").getByText("7h 30m").waitFor();
step("sleep: midnight crossing, averages from logged nights only, delete works");

// 4. Hydration: quick adds + custom amount.
await page.goto(`${BASE}/health/hydration`);
const waterRows = (n) => page.waitForFunction((n) => document.querySelectorAll("li").length >= n && [...document.querySelectorAll("li")].filter((li) => / ml|L$/.test(li.innerText.split("\n")[0])).length === n, n);
await page.getByRole("button", { name: "+250 ml" }).click();
await waterRows(1);
await page.getByRole("button", { name: "+250 ml" }).click();
await waterRows(2);
await page.getByLabel("Amount (ml)").fill("500");
await page.getByRole("button", { name: "Add", exact: true }).click();
await waterRows(3).catch(async (e) => { await shot("p2-debug-water"); throw e; });
await stat("Today").getByText("1 L", { exact: true }).waitFor();
await shot("p2-04-hydration");
step("hydration: quick adds and custom amount total correctly");

// 5. Mood: three low check-ins show the supportive note; energy/stress chart.
await page.goto(`${BASE}/mind`);
for (const [i, offset] of [-2, -1, 0].entries()) {
  await page.getByRole("button", { name: /Low$/ }).first().click();
  await page.getByRole("button", { name: "Energy 2 of 5" }).click();
  await page.getByRole("button", { name: "Stress 4 of 5" }).click();
  await page.getByLabel("Date", { exact: true }).fill(localDate(offset));
  await page.getByRole("button", { name: "Save check-in" }).click();
  await page.waitForFunction((n) => [...document.querySelectorAll("li")].filter((li) => /\(\d\/5\)/.test(li.innerText)).length === n, i + 1);
  // The form remounts after a save; wait for the cleared state before the next check-in.
  await page.getByRole("button", { name: "Save check-in" }).and(page.locator("[disabled]")).waitFor();
}
await page.getByText("Your last few check-ins have been low.").waitFor();
await stat("Average mood").getByText("2.0/5").waitFor();
await shot("p2-05-mind");
step("mood: check-ins saved, averages shown, gentle support note after a low stretch");

// 6. Activity: steps (highest of the day) and a workout.
await page.goto(`${BASE}/health/activity`);
await page.getByLabel("Steps for the day").fill("4200");
await page.getByRole("button", { name: "Save steps" }).click();
await page.getByText("Steps saved.").waitFor();
await page.getByLabel("Steps for the day").fill("8600");
await page.getByRole("button", { name: "Save steps" }).click();
await page.waitForFunction(() => document.body.innerText.includes("8,600 steps"));
await stat("Average steps").getByText("8,600", { exact: true }).waitFor();
await page.getByLabel("Workout", { exact: true }).fill("Run");
await page.getByLabel("Minutes").fill("35");
await page.getByLabel("Intensity").selectOption("moderate");
await page.getByRole("button", { name: "Add workout" }).click();
await page.getByText("Run · 35 min").waitFor();
await stat("Exercise").getByText("35 min", { exact: true }).waitFor();
await shot("p2-09-activity");
step("activity: highest step count per day, workout minutes");

// 7. Vitals: normal reading, then a very high one shows the urgent safety prompt.
await page.goto(`${BASE}/health/vitals`);
await page.getByLabel("Systolic (top)").fill("118");
await page.getByLabel("Diastolic (bottom)").fill("76");
await page.getByLabel("Pulse (optional)").fill("64");
await page.getByRole("button", { name: "Add reading" }).first().click();
await page.getByText("Blood pressure saved.").waitFor();
assert.equal(await page.getByText("This reading is very high").count(), 0, "no alert for a normal reading");
await page.getByText("64 bpm resting").waitFor(); // pulse stored as heart-rate reading
await page.getByLabel("Systolic (top)").fill("80");
await page.getByLabel("Diastolic (bottom)").fill("120");
await page.getByRole("button", { name: "Add reading" }).first().click();
await page.getByText("The bottom number should be lower than the top number.").waitFor();
await page.getByLabel("Systolic (top)").fill("186");
await page.getByLabel("Diastolic (bottom)").fill("112");
await page.getByRole("button", { name: "Add reading" }).first().click();
await page.getByText("This reading is very high").first().waitFor();
await page.getByLabel("Resting heart rate (bpm)").fill("58");
await page.getByRole("button", { name: "Add reading" }).nth(1).click();
await page.getByText("Heart rate saved.").waitFor();
await stat("Average resting heart rate").getByText("61 bpm", { exact: true }).waitFor();
await shot("p2-10-vitals");
step("vitals: blood pressure + pulse, validation, urgent prompt for 186/112, resting heart rate");

// 8. Body measurements.
await page.goto(`${BASE}/health/body`);
await page.getByLabel("Value (cm)").fill("84.5");
await page.getByLabel("Date", { exact: true }).fill(localDate(-14));
await page.getByRole("button", { name: "Add measurement" }).click();
await page.getByText("Measurement saved.").waitFor();
await page.getByLabel("Value (cm)").fill("82");
await page.getByLabel("Date", { exact: true }).fill(localDate(0));
await page.getByRole("button", { name: "Add measurement" }).click();
await page.waitForFunction(() => document.body.innerText.includes("-2.5 cm"));
await page.getByLabel("Measurement").selectOption("body_fat_pct");
await page.getByLabel("Value (%)").fill("90");
await page.getByRole("button", { name: "Add measurement" }).click();
await page.getByText("Enter 2 to 75%.").waitFor();
await shot("p2-11-body");
step("body: waist trend (-2.5 cm), body-fat range validation");

// 9. Hub now filled; sidebar highlights; dark + mobile render.
await page.goto(`${BASE}/health?range=30`);
await page.getByText("Average over 1 logged night", { exact: true }).waitFor({ timeout: 8000 }).catch(async (e) => { await shot("p2-debug-hub"); throw e; });
// Charts are drawn in the browser after they measure their container, so wait for them.
await page.waitForFunction(() => document.querySelectorAll(".recharts-surface").length === 7, null, { timeout: 10000 }).catch(() => undefined);
assert.equal(await page.locator(".recharts-surface").count(), 7, "seven charts on the hub");
await shot("p2-06-hub-filled");
await page.evaluate(() => {
  document.documentElement.classList.add("dark");
  document.documentElement.dataset.theme = "dark";
});
await shot("p2-07-hub-dark");
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: TZ, storageState: await ctx.storageState() });
const mp = await mobile.newPage();
mp.on("pageerror", (e) => errors.push(e.message));
await mp.goto(`${BASE}/health/sleep`);
await mp.locator(".recharts-surface").first().waitFor();
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
assert.ok(overflow <= 1, `no horizontal overflow on mobile (got ${overflow}px)`);
await shot("p2-08-sleep-mobile", mp);
step("hub shows all seven charts; dark theme and mobile layout render without overflow");

assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
console.log("\nPhase 2 health e2e passed.");
await browser.close();
