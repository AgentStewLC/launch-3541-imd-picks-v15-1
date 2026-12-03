// V22 Swarm report update: one best pick, up to two alternatives (with difference and main risk), five reasons, same
// helpers online and in the PDF, nothing invented. Run from web/: node --test tests/v22-report.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)); const dir = mkdtempSync(join(tmpdir(), "imd-v22-"));
const store = new Map();
globalThis.localStorage ??= { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
globalThis.document ??= { documentElement: {} };
const out = await build({ stdin: { contents: `export { buildDoc } from "./src/reportdoc"; export { bundlesFromText } from "./src/engine/report"; export { reportPicks } from "./src/toppicks"; export * from "./src/reasons"; export { V40_KEYS } from "./src/i18n-ui/v40"; export { hasEntry, tr } from "./src/i18n";`, resolveDir: join(here, ".."), loader: "ts" },
  bundle: true, format: "esm", platform: "node", write: false, logLevel: "error", loader: { ".woff2": "empty", ".webp": "empty", ".jpg": "empty", ".css": "empty" } });
const f = join(dir, "b.mjs"); writeFileSync(f, out.outputFiles[0].text); const m = await import(pathToFileURL(f).href);
const t = (s, v) => m.tr(s, v);
const json = readFileSync(join(here, "fixtures/job-0189caff/report.json"), "utf8"), md = readFileSync(join(here, "fixtures/job-0189caff/report.md"), "utf8");
const doc = m.buildDoc(md, [], { v3: m.bundlesFromText(json)[0], deliveredAtMs: Date.parse("2026-12-02T22:40:00Z") });
const s = m.reportPicks(doc);
// V22.1: the event's labelled notes (verified baseline, availability, goaltending) are delivered text as well.
const swarmText = (e) => [...e.topics.momentum, ...e.findings, ...e.topics.support, ...e.topics.against, ...e.topics.injuries, ...e.topics.risks, ...e.notes.map((n) => n.text)].join("\n");

test("every analysed event of job 0189caff has one best pick and exactly five numbered reasons", () => {
  const ok = s.events.filter((x) => x.status === "ok");
  assert.ok(ok.length >= 3, "three analysed NHL events");
  for (const x of ok) {
    assert.ok(x.picks[0] && x.picks[0].rank === 1, `${x.e.label}: best pick first`);
    assert.ok(x.picks.length <= 3, "at most two alternatives");
    const rs = m.fiveReasons(t, x);
    assert.deepEqual(rs.map((r) => r.n), [1, 2, 3, 4, 5]);
    assert.deepEqual(rs.map((r) => r.key), ["form", "h2h", "edge", "news", "value"]);
    assert.equal(m.sportKind(x.e), "team");
    assert.equal(rs[0].title, "Recent form and key statistics");
    for (const r of rs) assert.ok(r.lines.length >= 1 && r.lines.length <= 4, `${r.key} is concise`);
  }
});

test("reasons 1-4 are only the Swarm's own sentences or say 'not stated'; reason 5 restates the report's figures", () => {
  for (const x of s.events.filter((y) => y.status === "ok")) {
    const src = swarmText(x.e), rs = m.fiveReasons(t, x);
    for (const r of rs.slice(0, 4)) for (const l of r.lines) {
      if (!r.stated) { assert.equal(l, m.NOT_STATED); continue; }
      assert.ok(src.includes(l) || src.includes(l.replace(/…$/, "")), `${r.key} line is delivered text: ${l}`);
    }
    const best = x.picks[0], v = rs[4].lines.join(" ");
    if (!best.noP) assert.ok(v.includes(`${(best.p * 100).toFixed(1)}%`), "Swarm probability restated");
    if (best.odds) assert.ok(v.includes(String(best.odds.book)), "recorded bookmaker restated");
    assert.match(v, /how strong the evidence is, not the chance of winning|Confidence not stated by the Swarm/, "confidence distinguished from probability");
    assert.match(v, /Main risk: /);
  }
});

test("St. Louis: both alternatives state how they differ from the best pick (market, probability gap, price) and a main risk", () => {
  const x = s.events.find((y) => y.e.eventId === "nhl:espn:401892841"), [best, a2, a3] = x.picks;
  for (const a of [a2, a3]) {
    const d = m.altDiff(t, a, best);
    assert.ok(d.length >= 2, "market and probability lines");
    assert.match(d[0], /^Different market: |^Same market as the best pick/);
    const gap = (Math.round(Math.abs(a.p - best.p) * 1000) / 10).toFixed(1);
    assert.ok(d.some((l) => l.startsWith(`${gap} percentage points`)), `probability gap ${gap}`);
    if (a.odds && best.odds) assert.ok(d.some((l) => /^Pays (more|less): odds /.test(l)));
  }
  // V22.1: each alternative's main risk is its own delivered losing condition, not a repeated risk class.
  assert.match(m.altRisk(t, a2), /regulation draw/i);
  assert.match(m.altRisk(t, a3), /tied 60-minute score loses/i);
  assert.notEqual(m.altRisk(t, a2), m.altRisk(t, a3));
  assert.equal(m.altShortfall(t, x), undefined, "two alternatives: no shortfall note");
});

test("an event with fewer than two supported alternatives says so instead of inventing one", () => {
  const x = s.events.find((y) => y.e.eventId === "nhl:espn:401892840");
  assert.ok(x.picks.length < 3);
  const note = m.altShortfall(t, x);
  assert.ok(note && /alternative/.test(note), note);
  const one = { ...x, picks: [x.picks[0], { ...x.picks[0], rank: 2, key: "k2" }] };
  assert.match(m.altShortfall(t, one), /^Only one alternative is supported/);
});

const fake = (over) => ({ e: { n: 1, label: "Fighter A vs Fighter B", sides: ["Fighter A", "Fighter B"], league: "UFC", sport: "ufc", eventId: "ufc:espn:1", verdict: "unknown", findings: [], notes: [], prices: [], sources: [], md: "", topics: { momentum: [], injuries: [], risks: [], support: [], against: [], ...over.topics }, ...over.e }, picks: over.picks ?? [], status: "ok", markets: 2, outcomes: 4 });
const pick = { rank: 1, key: "mov/a", market: "Method of victory", selection: "Fighter A by KO/TKO", p: 0.42, odds: { decimal: 2.6, book: "BookX", at: "2026-12-02T10:00:00Z" }, implied: 1 / 2.6, ev: 0.092, confidence: "MODERATE", confidenceDerived: false, risk: "moderate", riskWhy: ["probability below 60%"], qualifying: true, primary: true, winnerMarket: false, prop: false, why: [], cautions: [], score: 0 };

test("boxing/MMA: fighter-specific sections; striking and previous-meeting evidence land in their own sections", () => {
  const x = fake({ topics: { momentum: ["Fighter A has won 4 straight, 3 by knockout.", "Fighter A beat Fighter B in their previous meeting by split decision."], support: ["Fighter A lands 5.8 significant strikes per minute against 3.1 for Fighter B."], against: ["Fighter B averages 2.4 takedowns per 15 minutes."], injuries: ["Fighter B took the bout on 10 days' notice after a weight cut issue."], risks: ["Fighter B's wrestling can neutralise the striking."] }, picks: [pick] });
  assert.equal(m.sportKind(x.e), "combat");
  const rs = m.fiveReasons(t, x);
  assert.deepEqual(rs.map((r) => r.title), ["Fighter records and recent form", "Previous meetings and style matchup", "Striking, grappling and fight-winning edges", "Weigh-in, camp and fight-day news", "Value, likelihood and risk"]);
  assert.match(rs[1].lines.join(" "), /previous meeting/);
  assert.match(rs[2].lines.join(" "), /strikes per minute|takedowns/);
  assert.match(rs[3].lines.join(" "), /notice/);
  assert.match(rs[0].lines.join(" "), /4 straight/);
  assert.match(rs[4].lines.join(" "), /42\.0%.*2\.6.*BookX/);
  assert.match(rs[4].lines.join(" "), /Main risk: Fighter B's wrestling/);
  assert.ok(!rs.some((r) => /lineup|goalie|pitcher/i.test(r.title)), "no team-sport fields forced on a fight");
});

test("tennis and golf use their own section titles", () => {
  assert.equal(m.sportKind({ sport: "tennis", league: "ATP" }), "duel");
  assert.equal(m.sportKind({ league: "PGA Tour" }), "field");
  assert.equal(m.sportKind({ league: "Premier League", sport: "soccer" }), "team");
  assert.equal(m.REASON_TITLES.duel.news, "Fitness, surface and conditions");
});

test("no evidence: five sections still shown, each saying it is not stated; nothing is filled in", () => {
  const x = fake({ e: { league: "NBA", sport: "nba", eventId: "nba:espn:2" }, picks: [{ ...pick, odds: undefined, implied: undefined, ev: undefined }] });
  const rs = m.fiveReasons(t, x);
  assert.equal(rs.length, 5);
  for (const r of rs.slice(0, 4)) { assert.equal(r.stated, false); assert.deepEqual(r.lines, [m.NOT_STATED]); }
  assert.match(rs[4].lines.join(" "), /Odds not recorded in the report, so value cannot be computed\./);
  assert.ok(!/\d+\.\d+ \(/.test(rs[4].lines.join(" ")), "no invented price");
});

test("every new string has an entry in every language, placeholders kept", () => {
  for (const lang of ["fr", "es", "pt", "it", "ru", "ja", "zh", "th", "pcm", "hi"]) for (const k of m.V40_KEYS) {
    assert.ok(m.hasEntry(lang, k), `${lang}: ${k}`);
  }
  const all = [...Object.values(m.REASON_TITLES).flatMap((x) => Object.values(x)), m.NOT_STATED, m.LEGEND, m.BEST_SUPPORTED, m.LIMITED_HEAD, m.LIMITED_WITH_PICK, m.LIMITED_NO_PICK, m.FIVE_HEAD];
  for (const k of all) assert.ok(m.V40_KEYS.includes(k), `catalogued: ${k}`);
});

test("online report and PDF call the same helpers for picks, alternatives and the five reasons", () => {
  const web = readFileSync(join(here, "../src/toppicksboard.tsx"), "utf8"), pdf = readFileSync(join(here, "../src/reportpdf.ts"), "utf8");
  for (const h of ["fiveReasons(", "altDiff(", "altRisk(", "altShortfall(", "LEGEND", "BEST_SUPPORTED", "LIMITED_HEAD", "FIVE_HEAD", "reasonText(", "calcText("]) {
    assert.ok(web.includes(h), `web uses ${h}`); assert.ok(pdf.includes(h), `PDF uses ${h}`);
  }
  assert.ok(pdf.includes("drawReasons(pg, picks, color)"), "PDF draws the five reasons on every event with a pick or a limited-evidence verdict");
  assert.ok(!/<p><span className="vchip vchip-no">\{t\("Swarm verdict"\)\}: \{t\("NO BET"\)\}<\/span><\/p>/.test(web), "NO BET is no longer the headline");
});
