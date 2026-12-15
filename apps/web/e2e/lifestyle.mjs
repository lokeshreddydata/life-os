/**
 * Phase 3 browser test: nutrition, discipline, goals and journal.
 * Same setup as smoke.mjs (local Supabase + `next start`), then:
 *   pnpm --filter @lifeos/web test:e2e:lifestyle
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SCREENSHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const email = `e2e-life-${Date.now()}@example.com`;
const password = "correct-horse-battery";
const TZ = "Asia/Kolkata";
const localDate = (o = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + o * 86_400_000));

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: TZ });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const step = (msg) => console.log(`✓ ${msg}`);
const stat = (label) => page.locator(".rounded-xl", { has: page.getByText(label, { exact: true }) }).first();

// Account with one starter habit.
await page.goto(`${BASE}/signup`);
await page.getByLabel("What should we call you?").fill("Life Tester");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: "Create account" }).click();
await page.waitForURL(/\/onboarding/);
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "10-minute walk" }).click();
await page.getByRole("button", { name: "Open my dashboard" }).click();
await page.waitForURL(/\/dashboard/);
step("account onboarded with a starter habit");

// 1. Nutrition.
await page.getByRole("link", { name: "Nutrition" }).first().click();
await page.waitForURL(/\/nutrition/);
await page.getByText("No meals logged today").first().waitFor();
await page.getByLabel("Meal", { exact: true }).selectOption("breakfast");
await page.getByLabel("What did you eat?").fill("Oats with banana");
await page.getByLabel("kcal").fill("380");
await page.getByLabel("Protein g").fill("14");
await page.getByRole("button", { name: "Add meal" }).click();
await page.getByText("Meal saved.").waitFor();
await page.getByLabel("What did you eat?").fill("Home-cooked thali");
await page.getByRole("button", { name: "Add meal" }).click();
await page.waitForFunction(() => document.body.innerText.includes("1 of 2 meals without calories"));
await stat("Today").getByText("380 kcal").waitFor();
await page.getByText("No calories · estimate").waitFor();
await shot("p3-01-nutrition");
step("nutrition: meals with and without calories; unknown calories are not zero");

// 2. Discipline.
await page.goto(`${BASE}/discipline`);
await page.getByText("No trackers yet").waitFor();
await page.getByLabel("Name").fill("Alcohol");
await page.getByLabel("Category").selectOption("alcohol");
await page.getByText("Stop", { exact: true }).click();
await page.getByLabel("Unit").fill("drinks");
await page.getByLabel("Starting").fill(localDate(-9));
await page.getByRole("button", { name: "Create tracker" }).click();
await page.getByText("Stopping · since").waitFor();
await stat("Days without").getByText("10", { exact: true }).waitFor();
await page.getByText("stopping suddenly can be dangerous").waitFor();
// A setback 4 days ago.
const card = page.locator(".lo-card", { hasText: "Alcohol" }).first();
await card.getByLabel(/^Amount/).fill("3");
await card.getByLabel("Date").fill(localDate(-4));
await card.getByLabel("Mark as a setback").check();
await card.getByLabel("Context note").fill("Friend's birthday");
await card.getByRole("button", { name: "Log", exact: true }).click();
await stat("Days without").getByText("4", { exact: true }).waitFor();
await stat("Longest run").getByText("5 days").waitFor();
await page.getByText("doesn't undo the work you've put in").waitFor();
assert.equal(await page.getByText(/fail|shame|bad job/i).count(), 0, "no shaming language");
// A reduce tracker with a limit.
await page.getByLabel("Name").fill("Social media");
await page.getByText("Cut down", { exact: true }).click();
await page.getByLabel("Unit").fill("hours");
await page.getByRole("spinbutton", { name: "Daily limit" }).fill("2");
await page.getByRole("button", { name: "Create tracker" }).click();
await page.getByText("limit 2 hours a day").waitFor();
const sm = page.locator(".lo-card", { hasText: "Social media" }).first();
await sm.getByLabel(/^Amount/).fill("1.5");
await sm.getByRole("button", { name: "Log", exact: true }).click();
await sm.getByText("1.5 hours").first().waitFor();
await shot("p3-02-discipline");
step("discipline: abstinence streak and longest run, supportive setback note, safety note, reduce tracker");

// 3. Goals.
await page.goto(`${BASE}/goals`);
await page.getByText("No goals yet").waitFor();
await page.getByLabel("Goal", { exact: true }).fill("Walk every day this month");
await page.getByLabel("Target date").fill(localDate(30));
await page.getByText("10-minute walk").click();
await page.getByRole("button", { name: "Create goal" }).click();
await page.getByText("30 days left").waitFor();
await page.locator("li", { hasText: "10-minute walk" }).getByText("No data yet").waitFor();
const slider = page.getByLabel("Goal progress");
await slider.focus();
for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
await page.waitForTimeout(800);
await page.reload();
assert.equal(await page.getByLabel("Goal progress").inputValue(), "20", "progress persisted");
await page.getByRole("button", { name: "Mark complete" }).click();
await page.getByText("Other goals").waitFor();
await page.locator("li", { hasText: "Walk every day" }).getByText("Completed", { exact: true }).waitFor();
await shot("p3-03-goals");
step("goals: create with linked habit, manual progress persists, complete");

// 4. Journal.
await page.goto(`${BASE}/journal`);
await page.getByText("Write today to start").waitFor();
await page.getByLabel("Title (optional)").fill("A good day");
await page.getByLabel("Entry", { exact: true }).fill("Walked by the lake and felt calm.");
await page.getByLabel("Mood (optional)").selectOption("4");
await page.getByRole("button", { name: "Save entry" }).click();
await page.getByText("Walked by the lake").waitFor();
await page.getByRole("button", { name: "Gratitude" }).click();
await page.getByLabel("Gratitude 1").fill("Clean air");
await page.getByLabel("Gratitude 2").fill("My sister's call");
await page.getByLabel("Date").fill(localDate(-1));
await page.getByRole("button", { name: "Save entry" }).click();
await page.getByText("My sister's call").waitFor();
await stat("Writing streak").getByText("2 days").waitFor();
await page.getByRole("link", { name: "Edit" }).first().click();
await page.getByLabel("Entry", { exact: true }).fill("Walked by the lake at sunset and felt calm.");
await page.getByRole("button", { name: "Save changes" }).click();
await page.getByText("at sunset").first().waitFor();
await page.goto(`${BASE}/journal?q=sunset`);
assert.equal(await page.locator("ul.space-y-3 > li").count(), 1, "search finds one entry");
await page.goto(`${BASE}/journal?edit=not-a-uuid`);
await page.getByText("New entry").waitFor();
await shot("p3-04-journal");
step("journal: entry, gratitude, edit, search, streak");

// 5. Sidebar has the Phase 3 modules enabled; mobile layout doesn't overflow.
await page.goto(`${BASE}/dashboard`);
for (const name of ["Nutrition", "Discipline", "Goals", "Journal"]) {
  assert.equal(await page.locator("aside").getByRole("link", { name }).count() >= 1, true, `${name} enabled in sidebar`);
}
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: TZ, storageState: await ctx.storageState() });
const mp = await mobile.newPage();
mp.on("pageerror", (e) => errors.push(e.message));
for (const path of ["/nutrition", "/discipline", "/goals", "/journal"]) {
  await mp.goto(`${BASE}${path}`);
  await mp.locator("h1").waitFor();
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `${path}: no horizontal overflow (got ${overflow}px)`);
}
await shot("p3-05-discipline-mobile", mp);
step("sidebar links enabled; mobile layouts fit");

assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
console.log(`\nPhase 3 lifestyle e2e passed (${email}).`);
await browser.close();
