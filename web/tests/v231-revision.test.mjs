// V23.1 revision: report warnings are rendered online and in the PDF, a refused price carries no odds or EV, completed
// report routes have no purchase dock or Picks counter, and the built export carries this source. Run from web/:
// node --test tests/v231-revision.test.mjs  (after npm run build)
import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)); const web = join(here, ".."); const dir = mkdtempSync(join(tmpdir(), "imd-v231-"));
const store = new Map();
globalThis.localStorage ??= { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
globalThis.document ??= { documentElement: {} };
const out = await build({ stdin: { contents: `export { buildDoc } from "./src/reportdoc"; export { bundlesFromText } from "./src/engine/report"; export { reportPicks } from "./src/toppicks"; export { hasEntry, tr } from "./src/i18n";`, resolveDir: web, loader: "ts" },
  bundle: true, format: "esm", platform: "node", write: false, logLevel: "error", loader: { ".woff2": "empty", ".webp": "empty", ".jpg": "empty", ".css": "empty" } });
const f = join(dir, "b.mjs"); writeFileSync(f, out.outputFiles[0].text); const m = await import(pathToFileURL(f).href);
const json = JSON.parse(readFileSync(join(here, "fixtures/job-0189caff/report.json"), "utf8")), md = readFileSync(join(here, "fixtures/job-0189caff/report.md"), "utf8");
const at = Date.parse("2026-12-02T22:40:00Z");
const broken = () => { const b = structuredClone(json); const r = b.reports[0]; const pm = r.markets.find((x) => x.id === r.primary.marketId); const o = pm.outcomes.find((x) => x.id === r.primary.outcomeId); o.price = { decimal: 0.95, book: "", observedAt: "x" }; delete o.interval; return b; };
const src = (p) => readFileSync(join(web, "src", p), "utf8");

test("a missing interval and a refused price become a visible warning, never a blocking problem", () => {
  const doc = m.buildDoc(md, [], { v3: m.bundlesFromText(JSON.stringify(broken()))[0], deliveredAtMs: at });
  assert.equal(doc.problems, undefined);
  assert.equal(doc.warnings.length, 1);
  assert.match(doc.warnings[0], /interval not stated/);
  assert.match(doc.warnings[0], /price must be a finite decimal above 1/);
  assert.ok(m.reportPicks(doc).events.find((x) => x.e.n === 1).picks[0], "the prediction is kept");
});

test("a refused price shows no odds and no EV; the JSON's stated EV is not reused with another quote", () => {
  const doc = m.buildDoc("", [], { v3: m.bundlesFromText(JSON.stringify(broken()))[0], deliveredAtMs: at });
  const p = m.reportPicks(doc).events.find((x) => x.e.n === 1).picks[0];
  assert.equal(p.odds?.decimal, undefined); assert.equal(p.ev, undefined);
  assert.ok(!JSON.stringify(doc.events[0]).includes("0.95"));
  const rec = m.reportPicks(m.buildDoc(md, [], { v3: m.bundlesFromText(JSON.stringify(broken()))[0], deliveredAtMs: at })).events.find((x) => x.e.n === 1).picks[0];
  assert.ok(!rec.odds || rec.odds.decimal > 1, "a quote shown is a verified one (recovered from the Markdown and labelled)");
  if (rec.odds) assert.ok(rec.cautions.some((c) => /Recovered from the verified Markdown/.test(c.k)));
});

test("the report dashboard and the PDF both render doc.warnings, translated in all 10 languages", () => {
  assert.match(src("reportdash.tsx"), /doc\.warnings\.map/);
  assert.match(src("reportpdf.ts"), /reportNotes\(pg, doc\)/);
  assert.match(src("reportpdf.ts"), /doc\.warnings \?\? \[\]/);
  for (const k of ["Optional data missing or recalculated:", "Each prediction is still shown. Missing parts read \"not stated\", and a price without a named bookmaker and time is not shown."])
    for (const lang of ["fr", "es", "pt", "it", "ru", "ja", "zh", "th", "pcm", "hi"]) assert.ok(m.hasEntry(lang, k), `${lang}: ${k}`);
});

test("completed report routes render no purchase dock and no Picks counter", () => {
  const s = src("main.tsx");
  assert.match(s, /const onReport = page === "#\/research";/);
  assert.match(s, /\{slip\.length > 0 && !onReport && \(\s*<div className="dock"/);
  assert.match(s, /\{!onReport && <a className="btn ghost slip-btn"/);
  assert.match(s, /querySelector<HTMLElement>\("a\[aria-current=page\]"\)/, "the current section tab is scrolled into view");
});

test("the committed export is built from this source", () => {
  const html = readFileSync(join(web, "..", "dist", "index.html"), "utf8");
  const js = /assets\/(index-[\w-]+\.js)/.exec(html)[1];
  assert.ok(readdirSync(join(web, "..", "dist", "assets")).includes(js));
  const b = readFileSync(join(web, "..", "dist", "assets", js), "utf8");
  for (const s of ["interval not stated", "optional data missing or recalculated", "Optional data missing or recalculated:", "rwarnings"]) assert.ok(b.includes(s), `bundle has: ${s}`);
});
