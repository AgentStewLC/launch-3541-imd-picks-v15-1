// V22.1 revision: reviewer findings on the Swarm report (five reasons, weak-evidence summary, draw no bet, stated
// confidence, duplicate alternatives, settlement period in the label, per-selection main risk, PDF wiring).
// Run from web/: node --test tests/v221-revision.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)); const dir = mkdtempSync(join(tmpdir(), "imd-v221-"));
const store = new Map();
globalThis.localStorage ??= { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
globalThis.document ??= { documentElement: {} };
const out = await build({ stdin: { contents: `export { buildDoc } from "./src/reportdoc"; export { bundlesFromText } from "./src/engine/report"; export * from "./src/toppicks"; export * from "./src/reasons"; export { picksRows } from "./src/reportpdf"; export { tr } from "./src/i18n";`, resolveDir: join(here, ".."), loader: "ts" },
  bundle: true, format: "esm", platform: "node", write: false, logLevel: "error", loader: { ".woff2": "empty", ".webp": "empty", ".jpg": "empty", ".css": "empty", ".png": "empty", ".svg": "empty" } });
const f = join(dir, "b.mjs"); writeFileSync(f, out.outputFiles[0].text); const m = await import(pathToFileURL(f).href);
const t = (s, v) => m.tr(s, v);
const json = readFileSync(join(here, "fixtures/job-0189caff/report.json"), "utf8"), md = readFileSync(join(here, "fixtures/job-0189caff/report.md"), "utf8");
const picksOf = (j) => m.reportPicks(m.buildDoc(md, [], { v3: m.bundlesFromText(j)[0], deliveredAtMs: Date.parse("2026-12-02T22:40:00Z") }));
const mutate = (fn) => { const o = JSON.parse(json); fn(o); return JSON.stringify(o); };
const s = picksOf(json);
const ev = (id, sum = s) => sum.events.find((x) => x.e.eventId === id);
const STL = "nhl:espn:401892841", TBL = "nhl:espn:401892840";
const src = (p) => readFileSync(join(here, "..", p), "utf8");

test("6d13cd8c: reasons 1-4 use the verified baseline and availability notes, never review or method notes", () => {
  const stl = m.fiveReasons(t, ev(STL)), tbl = m.fiveReasons(t, ev(TBL));
  assert.match(stl[0].lines.join(" "), /Last ten: 3–7–0 and 7–2–1/);
  assert.match(stl[0].lines.join(" "), /Season GF\/GA: Pittsburgh 2\.96\/3\.56/);
  assert.match(tbl[3].lines.join(" "), /Kucherov, Hagel and Hedman are reported out; Cirelli remains a game-time decision/);
  for (const rs of [stl, tbl]) for (const r of rs.slice(0, 4)) for (const l of r.lines) {
    assert.doesNotMatch(l, /differing snapshots|Model adjustment above the market|Recheck rejects|Stage \d|reviewer|Oddschecker AI percentage/i, `${r.key}: ${l}`);
  }
});

test("250f84f0: weak evidence leads with the best-supported option, never a NO BET headline (web and PDF rows)", () => {
  const nb = (alts) => mutate((o) => { const r = o.reports.find((x) => x.event.id === STL); r.primary = { decision: "insufficient-evidence", why: "Preview fixture: no verified prices qualify." }; r.eventVerdict = "NO BET"; if (alts) r.alternatives = alts; });
  const withAlt = ev(STL, picksOf(nb()));
  assert.ok(withAlt.noBet && withAlt.picks.length >= 1);
  assert.equal(m.summaryHead(t, withAlt), "Best-supported option");
  const row = m.picksRows(picksOf(nb())).rows.find((r) => r[1].startsWith("Pittsburgh"));
  assert.match(row[2], /^Best-supported option\nSt\. Louis Blues DNB/);
  assert.match(row[2], /no verified prices qualify/);
  assert.notEqual(row[3], "–", "the option's probability is printed");
  assert.equal(row[7], "NO BET", "the Swarm's stated verdict stays visible");
  const none = ev(STL, picksOf(nb([])));
  assert.equal(none.picks.length, 0);
  assert.equal(m.summaryHead(t, none), "Evidence is limited for this event");
  const row2 = m.picksRows(picksOf(nb([]))).rows.find((r) => r[1].startsWith("Pittsburgh"));
  assert.match(row2[2], /^Evidence is limited for this event/);
});

test("e7234ddf: draw no bet separates the regulation win, the refunded draw and the non-draw break-even", () => {
  const dnb = ev(STL).picks.find((p) => /DNB/.test(p.selection));
  const lead = m.calcText(t, dnb, ev(STL))[0];
  assert.match(lead, /Win in regulation 49\.0%/);
  assert.match(lead, /Draw refunds stake 22\.0%/);
  assert.match(lead, /Break-even among non-draw outcomes 60\.0%/);
  assert.match(lead, /win share among non-draw outcomes 62\.8%/);
  assert.doesNotMatch(lead, /against 60\.0% implied/);
  assert.match(m.valueText(t, dnb), /^Break-even among non-draw outcomes 60\.0% · Value \+3\.67%/);
  // Without the delivered split the conditional comparison is omitted, not estimated.
  const noSplit = m.calcText(t, { ...dnb, settle: undefined }, ev(STL))[0];
  assert.doesNotMatch(noSplit, /win share among non-draw|Draw refunds stake/);
  assert.match(noSplit, /Break-even among non-draw outcomes 60\.0%/);
});

test("254d6d94: a derived confidence reads 'Confidence not stated'; a stated one is shown as stated", () => {
  const best = ev(STL).picks[0];
  assert.equal(m.confShown(t, best), "MODERATE confidence");
  const derived = { ...ev(STL).picks[1], confidenceDerived: true, confidence: "HIGH" };
  assert.equal(m.confShown(t, derived), "Confidence not stated");
});

test("e5c0bfba: a declared alternative repeating the best pick is dropped, with the shortfall message", () => {
  const sum = picksOf(mutate((o) => { const r = o.reports.find((x) => x.event.id === STL); r.alternatives[0] = { ...r.primary, rank: 2 }; }));
  const x = ev(STL, sum);
  const labels = x.picks.map((p) => m.label(p));
  assert.equal(new Set(labels).size, labels.length, "no repeated wager");
  assert.equal(x.picks.length, 2);
  assert.match(m.altShortfall(t, x), /Only one alternative/);
  assert.doesNotMatch(m.altDiff(t, x.picks[1], x.picks[0])[0], /Same market as the best pick/);
});

test("a1d6ea3b: the shared label keeps a period that states settlement scope", () => {
  assert.match(m.label(ev(TBL).picks[0]), /^Under 6\.5 · Game total · Full game, including overtime and shootout/);
  assert.match(m.label(ev(STL).picks[0]), /Two-way moneyline · Full game, including overtime and shootout/);
});

test("37a6437e: alternatives' main risks are their own losing conditions; none stated says so", () => {
  const [, a2, a3] = ev(STL).picks;
  assert.match(m.altRisk(t, a2), /regulation draw/i);
  assert.match(m.altRisk(t, a3), /^A tied 60-minute score loses/);
  assert.equal(m.altRisk(t, { ...a3, why: [], rule: undefined }), m.NO_PICK_RISK);
});

test("ab0e5f27 / 9a37ce05 / 25863d58 / e8d664f5 / ba253cf0: PDF and board wiring", () => {
  const pdf = src("src/reportpdf.ts"), board = src("src/toppicksboard.tsx"), css = src("src/styles.css");
  // Full Research PDF draws the same recommendation renderer (banner, picks, five reasons) before the Markdown.
  assert.match(pdf, /eventBanner\(pg, x\.e, x\.e\.league, x\.e\.start, color, x\);\s*drawPicks\(pg, x, color\);\s*drawReasons\(pg, x, color\);/);
  assert.doesNotMatch(pdf, /const v = verdictOf\(tr, x\); if \(v\) \{ pg\.text\(`\$\{x\.e\.label\}: \$\{v\.pick\}`/);
  // Recovered page: one PDF, so it keeps the complete event content and no pointer to a second PDF.
  assert.match(src("src/recoveredpage.tsx"), /preliminary: true, fullPdf: false/);
  assert.match(pdf, /picks && \(picks\.picks\.length \|\| picks\.noBet\) && fullPdf\)/);
  // The banner is reserved with its measured leading pick.
  assert.match(pdf, /pg\.need\(picks && \(picks\.picks\.length \|\| picks\.noBet\) \? hh \+ 22 \+/);
  // At-a-glance summary collapsed at the top; event cards follow directly.
  assert.match(board, /<details className="rpanel xsum">/);
  assert.match(css, /\.pboard\{display:grid;gap:var\(--s4\)\}/);
});
