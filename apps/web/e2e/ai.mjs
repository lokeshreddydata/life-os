/**
 * Phase 5 browser test: LIFEOS Intelligence chat and briefings.
 * Needs the Edge Functions served against the local OpenAI stand-in
 * (scripts/openai-stub.mjs), so no real AI service is called:
 *   node scripts/openai-stub.mjs &
 *   supabase functions serve --env-file <OPENAI_API_KEY=stub, OPENAI_BASE_URL=http://<docker host>:8787/v1>
 *   pnpm --filter @lifeos/web test:e2e:ai
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SCREENSHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const email = `e2e-ai-${Date.now()}@example.com`;
const TZ = "Asia/Kolkata";

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: TZ });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const step = (msg) => console.log(`✓ ${msg}`);
const ask = async (text) => {
  await page.getByLabel("Ask LIFEOS Intelligence").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};

await page.goto(`${BASE}/signup`);
await page.getByLabel("What should we call you?").fill("AI Tester");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill("correct-horse-battery");
await page.getByRole("button", { name: "Create account" }).click();
await page.waitForURL(/\/onboarding/);
for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Open my dashboard" }).click();
await page.waitForURL(/\/dashboard/);
step("account onboarded");

// 1. Off by default: nothing can be asked.
await page.getByRole("link", { name: "LIFEOS Intelligence" }).first().click();
await page.waitForURL(/\/ai$/);
await page.getByText("LIFEOS Intelligence is off").waitFor();
assert.equal(await page.getByLabel("Ask LIFEOS Intelligence").isDisabled(), true);
step("AI is off until the user turns it on");

// 2. Turn it on in Settings.
await page.getByRole("link", { name: "Turn on in Settings" }).click();
await page.waitForURL(/\/settings/);
await page.getByLabel("Enable LIFEOS Intelligence").check();
await page.getByRole("button", { name: "Save privacy settings" }).click();
await page.getByText("Saved.").waitFor();

// 3. Some data, then a question.
await page.goto(`${BASE}/health/hydration`);
await page.getByLabel("Amount (ml)").fill("500");
await page.getByRole("button", { name: "Add", exact: true }).click();
await page.waitForFunction(() => [...document.querySelectorAll("li")].some((li) => li.innerText.startsWith("500 ml")));
await page.goto(`${BASE}/ai`);
assert.equal(await page.getByText("LIFEOS Intelligence is off").count(), 0);
await ask("How much water did I drink this week?");
await page.waitForURL(/\/ai\?c=[0-9a-f-]{36}$/);
const answer = page.getByTestId("ai-answer").first();
await answer.getByText("You logged water on 1 days (this week), averaging 500 ml on those days.").waitFor();
await answer.getByText("Water: 500 ml average on 1 logged days").waitFor();
await answer.getByText(/Period: this week\./).waitFor();
await page.getByRole("link", { name: "How much water did I drink this week?" }).waitFor();
step("question answered from the user's own data, period shown, conversation listed");

// 4. Follow-up in the same conversation.
const url = page.url();
await ask("And over the last 30 days?");
await page.getByTestId("ai-answer").nth(1).getByText(/\(last 30 days\)/).waitFor();
assert.equal(page.url(), url, "stays in the same conversation");
await page.reload();
assert.equal(await page.getByTestId("ai-answer").count(), 2, "history is kept");
await shot("p5-01-chat");
step("follow-up keeps the conversation and history survives a reload");

// 5. Urgent message: escalation, no model call needed.
await page.getByRole("link", { name: "New conversation" }).click();
await page.waitForURL(/\/ai$/);
await ask("I have chest pain and can't breathe");
await page.getByRole("alert").getByText("This may be urgent. Contact your local emergency number now.").waitFor();
step("urgent symptoms get an emergency message");

// 6. A failed answer is explained, not shown as an answer.
await page.getByRole("link", { name: "New conversation" }).click();
await page.waitForURL(/\/ai$/);
await ask("STUB_FAIL test");
await page.getByRole("alert").getByText("The AI service didn't respond properly. Please try again in a moment.").first().waitFor();
step("upstream failure is shown as a friendly error");

// 7. Briefings.
await page.goto(`${BASE}/ai`);
await page.getByRole("button", { name: "Create today's briefing" }).click();
const daily = page.getByLabel("Daily briefing");
await daily.getByText(/There isn't much logged|You logged water/).waitFor();
await daily.getByRole("button", { name: "Refresh" }).waitFor();
await page.getByRole("button", { name: "Create weekly summary" }).click();
await page.getByLabel("Weekly summary").getByRole("button", { name: "Refresh" }).waitFor();
await shot("p5-02-briefings");
step("daily briefing and weekly summary created and stored");

// 8. Delete a conversation.
const before = await page.getByRole("button", { name: /^Delete conversation/ }).count();
await page.getByRole("button", { name: "Delete conversation How much water did I drink this week?" }).click();
await page.getByRole("button", { name: "Delete", exact: true }).click();
await page.waitForFunction((n) => document.querySelectorAll('button[aria-label^="Delete conversation"]').length === n - 1, before);
step("conversation deleted");

// 9. Phone layout.
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: TZ, storageState: await ctx.storageState() });
const mp = await mobile.newPage();
await mp.goto(`${BASE}/ai`);
await mp.waitForLoadState("networkidle");
assert.ok((await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, "no horizontal overflow");
await mp.getByRole("link", { name: "AI", exact: true }).waitFor();
await shot("p5-03-mobile", mp);
await mobile.close();
step("AI page fits a phone and the AI tab is enabled");

assert.deepEqual(errors, [], `no page errors: ${errors.join("; ")}`);
await browser.close();
console.log(`\nPhase 5 AI e2e passed (${email}).`);
