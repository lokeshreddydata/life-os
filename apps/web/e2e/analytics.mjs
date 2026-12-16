/**
 * Phase 4 browser test: analytics, reports (PDF/CSV) and health records.
 * Same setup as smoke.mjs (local Supabase + `next start`), then:
 *   pnpm --filter @lifeos/web test:e2e:analytics
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SCREENSHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const email = `e2e-stats-${Date.now()}@example.com`;
const password = "correct-horse-battery";
const TZ = "Asia/Kolkata";
const localDate = (o = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + o * 86_400_000));

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: TZ, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const step = (msg) => console.log(`✓ ${msg}`);
const card = (label) => page.getByLabel(`${label} analytics`);

async function signUp(p, mail, name) {
  await p.goto(`${BASE}/signup`);
  await p.getByLabel("What should we call you?").fill(name);
  await p.getByLabel("Email").fill(mail);
  await p.getByLabel("Password").fill(password);
  await p.getByRole("button", { name: "Create account" }).click();
  await p.waitForURL(/\/onboarding/);
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("button", { name: "Open my dashboard" }).click();
  await p.waitForURL(/\/dashboard/);
}

await signUp(page, email, "Stats Tester");
step("account onboarded");

// 1. Empty analytics: no charts, no zeros.
await page.getByRole("link", { name: "Analytics" }).first().click();
await page.waitForURL(/\/analytics/);
await page.getByText("Nothing logged in this range yet").waitFor();
step("analytics empty state for a new account");

// 2. Log weight (40 days ago and today) and water today.
await page.goto(`${BASE}/health/weight`);
await page.getByLabel("Weight (kg)").fill("73.4");
await page.getByLabel("Date", { exact: true }).fill(localDate(-40));
await page.getByRole("button", { name: "Add weight" }).click();
await page.getByText("Weight saved.").waitFor();
await page.getByLabel("Weight (kg)").fill("72.1");
await page.getByLabel("Date", { exact: true }).fill(localDate(0));
await page.getByRole("button", { name: "Add weight" }).click();
await page.waitForFunction(() => document.body.innerText.includes("72.1 kg"));
await page.goto(`${BASE}/health/hydration`);
await page.getByLabel("Amount (ml)").fill("500");
await page.getByRole("button", { name: "Add", exact: true }).click();
await page.waitForFunction(() => [...document.querySelectorAll("li")].some((li) => li.innerText.startsWith("500 ml")));

await page.goto(`${BASE}/analytics?range=30d`);
await card("Weight").getByText("1 of 30 days logged").waitFor();
await card("Weight").getByText("72.1 kg").waitFor();
await card("Weight").getByText("−1.3 kg").waitFor(); // vs the 30 days before (73.4)
await card("Water").getByText("500 ml").first().waitFor();
await card("Water").getByText("no earlier data to compare").waitFor();
await page.getByRole("heading", { name: "No data in this range" }).waitFor();
assert.equal(await page.getByLabel("Steps analytics").count(), 0, "no steps card without step data");
await shot("p4-01-analytics");
step("analytics: logged-day counts, change vs previous period, metrics without data listed separately");

// 3. Long and custom ranges.
await page.getByRole("link", { name: "1 year" }).click();
await page.waitForURL(/range=1y/);
await card("Weight").getByText(/2 of 365 days logged/).waitFor();
await card("Weight").getByText(/weekly average/).waitFor();
await page.getByLabel("From", { exact: true }).fill(localDate(-5));
await page.getByLabel("To", { exact: true }).fill(localDate(-10));
await page.getByRole("button", { name: "Apply" }).click();
await page.getByRole("alert").getByText("The start date must be before the end date.").waitFor();
await page.getByLabel("From", { exact: true }).fill(localDate(-45));
await page.getByLabel("To", { exact: true }).fill(localDate(-35));
await page.getByRole("button", { name: "Apply" }).click();
await card("Weight").getByText("73.4 kg").waitFor();
assert.equal(await page.getByLabel("Water analytics").count(), 0);
step("analytics: 1-year weekly points, custom range validation and results");

// 4. CSV export.
await page.goto(`${BASE}/analytics?range=7d`);
const [csvDl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download CSV" }).click()]);
assert.match(csvDl.suggestedFilename(), /^lifeos-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/);
const csv = readFileSync(await csvDl.path(), "utf8").replace(/^﻿/, "").trim().split("\r\n");
assert.equal(csv[0], "date,lifeos_score,habit_completion_pct,sleep_minutes,water_ml,steps,exercise_minutes,weight_kg,mood_1_5,stress_1_5,calories_kcal");
assert.equal(csv.length, 8, "header + 7 days");
const todayRow = csv.find((r) => r.startsWith(localDate(0))).split(",");
assert.equal(todayRow[4], "500");
assert.equal(todayRow[7], "72.1");
assert.equal(csv.find((r) => r.startsWith(localDate(-1))).split(",").slice(3).join(","), ",,,,,,,", "a day with nothing logged is empty, not zero");
step("CSV export: one row per day, empty cells for missing data");

// 5. Reports + PDF + print layout.
await page.getByRole("link", { name: "Weekly and monthly reports" }).click();
await page.waitForURL(/\/analytics\/reports/);
await page.getByRole("heading", { name: /^Week of / }).waitFor();
await page.getByRole("row", { name: /Water/ }).getByText("500 ml").waitFor();
await page.getByRole("row", { name: /Steps/ }).getByText("Not logged").waitFor();
const [pdfDl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download PDF" }).click()]);
const pdf = readFileSync(await pdfDl.path());
assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
assert.ok(pdf.length > 1500, "PDF has content");
await shot("p4-02-report");
await page.getByRole("link", { name: "Monthly" }).click();
await page.waitForURL(/period=month/);
await page.getByRole("link", { name: "Previous month" }).click();
await page.waitForURL(/date=/);
await page.getByRole("row", { name: /Water/ }).getByText("Not logged").waitFor();
await page.emulateMedia({ media: "print" });
assert.equal(await page.locator("aside").isVisible(), false, "sidebar hidden when printing");
assert.equal(await page.getByRole("link", { name: "Download PDF" }).isVisible(), false);
await page.emulateMedia({ media: "screen" });
step("reports: weekly/monthly, navigation, PDF download, print layout");

// 6. Health records.
const pdfFile = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
await page.getByRole("link", { name: "Health records" }).first().click();
await page.waitForURL(/\/records/);
await page.getByText("No records yet").waitFor();
const upload = async (name, mimeType, buffer, title, category, tags) => {
  await page.getByLabel("File").setInputFiles({ name, mimeType, buffer });
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Type").selectOption(category);
  await page.getByLabel("Tags").fill(tags);
  await page.getByRole("button", { name: "Upload" }).click();
};
await upload("fake.pdf", "application/pdf", Buffer.from("MZ\x90\x00 this is not a pdf"), "Fake", "other", "");
await page.getByText("Upload a PDF, JPEG, PNG, WebP, HEIC or plain-text file.").waitFor();
await upload("CBC Dec.pdf", "application/pdf", pdfFile, "Complete blood count", "blood_test", "CBC, annual");
await page.getByText("Uploaded. Only you can see it.").waitFor();
await upload("rash.png", "image/png", png, "Skin photo", "other", "derm");
await page.waitForFunction(() => document.body.innerText.includes("Skin photo") && document.body.innerText.includes("Complete blood count"));
await page.getByLabel("Search records").fill("cbc");
await page.getByRole("button", { name: "Search", exact: true }).click();
await page.waitForURL(/q=cbc/);
await page.getByText("Complete blood count").waitFor();
assert.equal(await page.getByText("Skin photo").count(), 0);
await page.getByRole("link", { name: "Scan", exact: true }).click();
await page.getByText("No records match").waitFor();
await shot("p4-03-records");

await page.goto(`${BASE}/records`);
await page.getByText("Complete blood count").click();
await page.waitForURL(/\/records\/[0-9a-f-]{36}$/);
const frameSrc = await page.getByTitle("Preview of Complete blood count").getAttribute("src");
const pdfRes = await page.request.get(`${BASE}${frameSrc}`);
assert.equal(pdfRes.headers()["content-type"], "application/pdf");
assert.equal(pdfRes.headers()["x-frame-options"], "SAMEORIGIN", "PDF can be previewed inside its record page");
assert.equal((await page.request.get(`${BASE}/records`)).headers()["x-frame-options"], "DENY", "app pages can't be framed");
await page.goto(`${BASE}/records`);
await page.getByText("Skin photo").click();
await page.waitForURL(/\/records\/[0-9a-f-]{36}$/);
const imgSrc = await page.getByRole("img", { name: "Skin photo" }).getAttribute("src");
assert.match(imgSrc, /^\/api\/records\/[0-9a-f-]{36}\/file$/);
const html = await page.content();
assert.ok(!html.includes("/storage/v1") && !html.includes(":54321"), "no storage URL in the page");
const res = await page.request.get(`${BASE}${imgSrc}`);
assert.equal(res.status(), 200);
assert.equal(res.headers()["content-type"], "image/png");
assert.match(res.headers()["cache-control"], /no-store/);
assert.equal(res.headers()["x-content-type-options"], "nosniff");
assert.deepEqual(Buffer.from(await res.body()), png);
await page.getByLabel("Title").fill("Skin photo, left arm");
await page.getByRole("button", { name: "Save details" }).click();
await page.getByText("Saved.").waitFor();
await page.getByRole("heading", { name: "Skin photo, left arm" }).waitFor();
await shot("p4-04-record");

// Another account can't open this file, even with its address.
const other = await browser.newContext({ timezoneId: TZ });
const op = await other.newPage();
await signUp(op, `e2e-stats-other-${Date.now()}@example.com`, "Other");
assert.equal((await op.request.get(`${BASE}${imgSrc}`)).status(), 404);
assert.equal((await op.goto(`${BASE}${imgSrc.replace("/api/records/", "/records/").replace("/file", "")}`)).status(), 404);
await other.close();
// Signed out: no access either.
const anon = await browser.newContext();
const anonRes = await anon.request.get(`${BASE}${imgSrc}`, { maxRedirects: 0 });
assert.ok([307, 401].includes(anonRes.status()), `signed-out request refused (${anonRes.status()})`);
await anon.close();

await page.getByRole("button", { name: "Delete Skin photo, left arm" }).click();
await page.getByRole("button", { name: "Delete", exact: true }).click();
await page.waitForURL(/\/records$/);
assert.equal(await page.getByText("Skin photo, left arm").count(), 0);
assert.equal((await page.request.get(`${BASE}${imgSrc}`)).status(), 404);
step("records: content-checked upload, search, filters, private streaming, edit, isolation, delete");

// 7. Mobile layouts.
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: TZ, storageState: await ctx.storageState() });
const mp = await mobile.newPage();
for (const path of ["/analytics?range=30d", "/analytics/reports", "/records"]) {
  await mp.goto(`${BASE}${path}`);
  await mp.waitForLoadState("networkidle");
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `${path} has no horizontal overflow (${overflow}px)`);
}
await shot("p4-05-analytics-mobile", mp);
await mobile.close();
step("analytics, reports and records fit a phone screen");

assert.deepEqual(errors, [], `no page errors: ${errors.join("; ")}`);
await browser.close();
console.log(`\nPhase 4 analytics e2e passed (${email}).`);
