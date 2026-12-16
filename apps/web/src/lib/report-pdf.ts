import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatMetricChange, formatMetricValue, localDate } from "@lifeos/business-logic";
import type { PeriodReport } from "@lifeos/database";

/**
 * Renders a weekly or monthly report as an A4 PDF. Uses the standard
 * Helvetica font, so characters outside Western European text (for example
 * emoji or non-Latin habit names) print as "?". The on-screen report and the
 * browser's "Save as PDF" keep every character.
 */

const A4: [number, number] = [595.28, 841.89];
const M = 48; // margin
const INK = rgb(0.11, 0.11, 0.13);
const MUTED = rgb(0.42, 0.42, 0.46);
const LINE = rgb(0.86, 0.86, 0.88);
const ACCENT = rgb(0.39, 0.35, 0.95);

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export async function renderReportPdf(report: PeriodReport): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`LIFEOS ${report.period}ly report, ${fmtDate(report.from)}`);
  doc.setProducer("LIFEOS");
  doc.setCreator("LIFEOS");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const units = report.profile.unit_system === "imperial" ? "imperial" : "metric";

  /** Replaces characters the standard font can't encode. */
  const safe = (text: string, font: PDFFont) =>
    [...text.replace(/−/g, "-")]
      .map((ch) => {
        try {
          font.encodeText(ch);
          return ch;
        } catch {
          return "?";
        }
      })
      .join("");

  let page: PDFPage = doc.addPage(A4);
  let y = A4[1] - M;
  const ensure = (h: number) => {
    if (y - h < M + 24) {
      page = doc.addPage(A4);
      y = A4[1] - M;
    }
  };
  const text = (s: string, x: number, size: number, font = regular, color = INK) => page.drawText(safe(s, font), { x, y, size, font, color });
  /** Draws wrapped text and moves down. */
  const para = (s: string, size = 10.5, font = regular, color = INK, indent = 0) => {
    const words = safe(s, font).split(/\s+/);
    const width = A4[0] - 2 * M - indent;
    let line = "";
    const flush = () => {
      ensure(size + 4);
      page.drawText(line, { x: M + indent, y, size, font, color });
      y -= size + 4;
      line = "";
    };
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        flush();
        line = w;
      } else line = next;
    }
    if (line) flush();
  };
  const heading = (s: string) => {
    ensure(36);
    y -= 12;
    text(s, M, 13, bold);
    y -= 8;
    page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.6, color: LINE });
    y -= 16;
  };

  // Title
  text("LIFEOS", M, 10, bold, ACCENT);
  y -= 24;
  text(`${report.period === "week" ? "Weekly" : "Monthly"} report`, M, 22, bold);
  y -= 18;
  text(
    `${fmtDate(report.from)} - ${fmtDate(report.to)}${report.inProgress ? " (in progress)" : ""}  ·  compared with ${fmtDate(report.previous.from)} - ${fmtDate(report.previous.to)}`,
    M,
    10,
    regular,
    MUTED,
  );
  y -= 10;

  heading("Highlights");
  for (const h of report.highlights) {
    ensure(16);
    text("•", M, 10.5, regular, ACCENT);
    para(h, 10.5, regular, INK, 12);
    y -= 2;
  }

  heading("Your numbers");
  const cols = [M, M + 150, M + 250, M + 350, M + 440];
  const head = ["Metric", "This period", "Before", "Change", "Days logged"];
  head.forEach((h, i) => text(h, cols[i]!, 9, bold, MUTED));
  y -= 16;
  for (const m of report.metrics) {
    ensure(18);
    const cur = m.stats.average === null ? "Not logged" : formatMetricValue(m.unit, m.stats.average, units);
    const prev = m.previousStats.average === null ? "-" : formatMetricValue(m.unit, m.previousStats.average, units);
    const change = formatMetricChange(m.unit, m.comparison.change, units) ?? "-";
    const cells = [m.label, cur, prev, change, `${m.stats.loggedDays} of ${m.stats.totalDays}`];
    cells.forEach((c, i) => text(c, cols[i]!, 10, i === 0 ? bold : regular, m.stats.average === null && i > 0 ? MUTED : INK));
    y -= 8;
    page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.4, color: LINE });
    y -= 10;
  }
  y -= 2;
  para("Averages use logged days only. Days you didn't log are not counted as zero.", 8.5, regular, MUTED);

  heading("Habits");
  if (!report.habits.length) para("No habits yet.", 10.5, regular, MUTED);
  for (const h of report.habits) {
    ensure(16);
    text(h.name, M, 10.5);
    text(h.rate === null ? "No check-ins" : `${h.rate}% of check-ins done`, M + 250, 10.5, regular, h.rate === null ? MUTED : INK);
    text(`${h.done} completed`, M + 420, 10.5, regular, MUTED);
    y -= 16;
  }

  heading("Also this period");
  const also = [
    `Workouts: ${report.workouts.count}${report.workouts.count ? ` (${report.workouts.minutes} min)` : ""}`,
    `Journal entries: ${report.journalEntries}`,
    `Goals completed: ${report.goalsCompleted.length ? report.goalsCompleted.join(", ") : "none"}`,
    ...(report.disciplineSetbacks ? [`Setbacks noted in discipline trackers: ${report.disciplineSetbacks}. Each day is a fresh start.`] : []),
  ];
  for (const a of also) para(a);

  // Footer on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(safe(`LIFEOS · generated ${fmtDate(localDate(report.profile.timezone))} · for personal tracking, not medical advice · page ${i + 1} of ${pages.length}`, regular), {
      x: M,
      y: M - 20,
      size: 8,
      font: regular,
      color: MUTED,
    });
  });
  return doc.save();
}
