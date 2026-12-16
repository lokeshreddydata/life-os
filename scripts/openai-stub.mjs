/**
 * A local stand-in for the OpenAI Chat Completions API, for testing the AI
 * plumbing without a key. It never calls the real service. It checks the
 * request shape, records each request to OPENAI_STUB_LOG (JSON lines), and
 * answers from the stats it was sent, so tests can see real data flow through.
 *
 *   node scripts/openai-stub.mjs            # listens on :8787
 *   OPENAI_BASE_URL=http://<host>:8787/v1 OPENAI_API_KEY=stub supabase functions serve
 *
 * Messages containing "STUB_FAIL" get a 500, "STUB_JUNK" gets a reply that is not the schema.
 */
import { createServer } from "node:http";
import { appendFileSync } from "node:fs";

const PORT = Number(process.env.PORT ?? 8787);
const LOG = process.env.OPENAI_STUB_LOG ?? "/tmp/openai-stub.jsonl";

createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const send = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (req.method !== "POST" || req.url !== "/v1/chat/completions") return send(404, { error: "not found" });
  if (!/^Bearer \S+/.test(req.headers.authorization ?? "")) return send(401, { error: "no key" });
  const body = JSON.parse(raw);
  appendFileSync(LOG, `${JSON.stringify(body)}\n`);
  const last = body.messages.at(-1).content;
  if (last.includes("STUB_FAIL")) return send(500, { error: "boom" });
  const ctx = JSON.parse(last.slice(last.indexOf("{"), last.lastIndexOf("}") + 1));
  const water = ctx.stats?.water_ml;
  const answer = {
    answer: water?.logged_days
      ? `You logged water on ${water.logged_days} days (${ctx.period.label}), averaging ${water.average} ml on those days.`
      : `There isn't much logged for ${ctx.period.label}, so I can't say much yet.`,
    highlights: water?.logged_days ? [`Water: ${water.average} ml average on ${water.logged_days} logged days`] : [],
    suggestions: ["Keep logging a little each day."],
    data_used: [`water, ${ctx.period.from} to ${ctx.period.to}`],
    uncertainty: water?.logged_days ? "Days without entries are unknown." : "Very little data.",
    safety_flag: "none",
  };
  const content = last.includes("STUB_JUNK") ? JSON.stringify({ nope: true }) : JSON.stringify(answer);
  send(200, {
    id: "stub",
    model: body.model,
    choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
    usage: { prompt_tokens: raw.length, completion_tokens: content.length },
  });
}).listen(PORT, "0.0.0.0", () => console.log(`OpenAI stub on :${PORT}, logging to ${LOG}`));
