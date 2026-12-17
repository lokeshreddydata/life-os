import { Platform } from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { File as FsFile, Paths } from "expo-file-system";
import { formatMetricChange, formatMetricValue } from "@lifeos/business-logic";
import type { PeriodReport } from "@lifeos/database";

/** Saves text to the app's cache and opens the share sheet (web: downloads it). */
export async function shareTextFile(name: string, text: string, mimeType: string) {
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new FsFile(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
}

/** Renders HTML to a PDF and opens the share sheet (web: the print dialog, where "Save as PDF" is available). */
export async function sharePdf(html: string, name: string) {
  if (Platform.OS === "web") return Print.printAsync({ html });
  const { uri } = await Print.printToFileAsync({ html });
  const file = new FsFile(Paths.cache, name);
  if (file.exists) file.delete();
  await new FsFile(uri).move(file);
  await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: name });
}

/**
 * Opens a private health record from a 60-second signed link. On a phone the
 * file is downloaded into the app's cache and opened in the system viewer, so
 * the link never goes to a browser history.
 */
export async function openPrivateFile(signedUrl: string, fileName: string) {
  if (Platform.OS === "web") {
    window.open(signedUrl, "_blank", "noopener,noreferrer");
    return;
  }
  const dest = new FsFile(Paths.cache, fileName.replace(/[^\w.\-]+/g, "_"));
  if (dest.exists) dest.delete();
  const file = await FsFile.downloadFileAsync(signedUrl, dest, { idempotent: true });
  if (await file.canPreview()) await file.preview();
  else await Sharing.shareAsync(file.uri);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** The report as a printable HTML page (every value escaped). */
export function reportHtml(r: PeriodReport): string {
  const units = r.profile.unit_system === "imperial" ? "imperial" : "metric";
  const rows = r.metrics
    .map((m) => {
      const cur = m.stats.average === null ? "Not logged" : formatMetricValue(m.unit, m.stats.average, units);
      const prev = m.previousStats.average === null ? "—" : formatMetricValue(m.unit, m.previousStats.average, units);
      const ch = formatMetricChange(m.unit, m.comparison.change, units) ?? "—";
      return `<tr><td><b>${esc(m.label)}</b></td><td>${esc(cur)}</td><td>${esc(prev)}</td><td>${esc(ch)}</td><td>${m.stats.loggedDays} of ${m.stats.totalDays}</td></tr>`;
    })
    .join("");
  const habits = r.habits.length
    ? r.habits.map((h) => `<li>${esc(h.name)}: ${h.rate === null ? "no check-ins" : `${h.rate}% of check-ins done, ${h.done} completed`}</li>`).join("")
    : "<li>No habits yet.</li>";
  return `<!doctype html><html><head><meta charset="utf-8"><title>LIFEOS report</title><style>
body{font-family:-apple-system,Roboto,Helvetica,Arial,sans-serif;color:#1c1c21;margin:32px;font-size:13px}
h1{font-size:24px;margin:4px 0}h2{font-size:15px;margin:22px 0 8px;border-bottom:1px solid #ddd;padding-bottom:6px}
.brand{color:#6359f2;font-weight:700;font-size:11px}.muted{color:#6b6b75}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 4px;border-bottom:1px solid #eee}th{color:#6b6b75;font-weight:600;font-size:11px}
</style></head><body>
<div class="brand">LIFEOS</div><h1>${r.period === "week" ? "Weekly" : "Monthly"} report</h1>
<div class="muted">${fmtDate(r.from)} – ${fmtDate(r.to)}${r.inProgress ? " (in progress)" : ""} · compared with ${fmtDate(r.previous.from)} – ${fmtDate(r.previous.to)}</div>
<h2>Highlights</h2><ul>${r.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>
<h2>Your numbers</h2><table><tr><th>Metric</th><th>This period</th><th>Before</th><th>Change</th><th>Days logged</th></tr>${rows}</table>
<p class="muted">Averages use logged days only. Days you didn't log are not counted as zero.</p>
<h2>Habits</h2><ul>${habits}</ul>
<h2>Also this period</h2><ul><li>Workouts: ${r.workouts.count}${r.workouts.count ? ` (${r.workouts.minutes} min)` : ""}</li><li>Journal entries: ${r.journalEntries}</li><li>Goals completed: ${r.goalsCompleted.length ? esc(r.goalsCompleted.join(", ")) : "none"}</li></ul>
<p class="muted">For personal tracking only, not medical advice.</p></body></html>`;
}
