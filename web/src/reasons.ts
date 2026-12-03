/**
 * V22 report content: the FIVE CLEAR REASONS of every analysed event, and for each alternative how it differs from the
 * best pick and its main risk. The web report (toppicksboard.tsx) and the PDF (reportpdf.ts) both call these helpers,
 * so both formats print the same sentences in the same order.
 *
 * Nothing here is written by the site. Reasons 1–4 are the Swarm's own sentences (the event's delivered momentum,
 * findings, supporting and opposing evidence and injury/lineup notes), sorted into the five sections by plain keyword
 * rules and adapted to the sport (fighters, players or teams). Reason 5 restates the best pick's figures that the report
 * already carries (Swarm probability, recorded odds, implied probability, value, confidence) and the Swarm's first
 * stated risk. A section with no delivered evidence says so; nothing is filled in.
 */
import { decText, sentences, type DocEvent } from "./reportdoc";
import { calcText, confShown, type EventPicks, type TopPick } from "./toppicks";

type Tr = (s: string, v?: Record<string, string | number>) => string;
export type SportKind = "combat" | "duel" | "field" | "team";
export type ReasonKey = "form" | "h2h" | "edge" | "news" | "value";
export type Reason = { n: number; key: ReasonKey; title: string; lines: string[]; stated: boolean };

/** Combat sports, one-on-one racket/cue/darts sports, field events (golf, racing) and team sports. */
export function sportKind(e: Pick<DocEvent, "sport" | "league" | "eventId">): SportKind {
  const s = `${e.sport ?? ""} ${e.league ?? ""} ${e.eventId ?? ""}`.toLowerCase();
  if (/\b(mma|ufc|boxing|bellator|pfl|kickboxing|muay thai|one championship|fight night)\b/.test(s)) return "combat";
  if (/\b(tennis|atp|wta|itf|badminton|table[- ]tennis|squash|padel|darts|pdc|snooker)\b/.test(s)) return "duel";
  if (/\b(golf|pga|lpga|dp world|liv|formula|f1|motogp|nascar|indycar|motorsports?|horse|racing|cycling)\b/.test(s)) return "field";
  return "team";
}

/** Section titles per sport kind (English keys, translated by t()). */
export const REASON_TITLES: Record<SportKind, Record<ReasonKey, string>> = {
  team: { form: "Recent form and key statistics", h2h: "Head-to-head and matchup", edge: "Strengths, weaknesses and tactics", news: "Injuries, lineups and conditions", value: "Value, likelihood and risk" },
  combat: { form: "Fighter records and recent form", h2h: "Previous meetings and style matchup", edge: "Striking, grappling and fight-winning edges", news: "Weigh-in, camp and fight-day news", value: "Value, likelihood and risk" },
  duel: { form: "Recent form and key statistics", h2h: "Head-to-head record", edge: "Strengths, weaknesses and playing style", news: "Fitness, surface and conditions", value: "Value, likelihood and risk" },
  field: { form: "Recent form and key statistics", h2h: "Course, track and field matchup", edge: "Strengths, weaknesses and competitive edges", news: "Fitness, entries and conditions", value: "Value, likelihood and risk" },
};
export const NOT_STATED = "Not stated in the Swarm report for this event.";

const H2H = /head[- ]to[- ]head|\bh2h\b|previous meeting|last meeting|\bmeetings?\b|\bmet\b|rematch|series (?:lead|record|between)|all-time|face[- ]?off|duel record/i;
const MATCHUP = /match-?up|\bstyle\b|stance|southpaw|orthodox|\breach\b|course history|track record at|at this (?:course|track|venue)/i;
const EDGE_COMBAT = /strik|grappl|wrestl|takedown|submission|knock ?out|\bt?ko\b|cardio|power|\bjab\b|clinch|ground game|volume|defen[cs]e|chin\b/i;
const NEWS = /injur|lineup|line-up|starting|starter|goalie|goaltender|pitcher|absent|suspen|doubtful|questionable|ruled out|out for|returns? from|weather|\bvenue\b|travel|\brest\b|back-to-back|altitude|surface|weigh|\bcamp\b|short notice|weight cut|layoff|fatigue|\bgrid\b|qualif|conditions|\bgoing\b|scratched|withdr/i;
const FORM = /\bform\b|last \d+|recent|streak|\bwon\b|\blost\b|record|average|per (?:game|match|round|fight)|\d+-\d+|\d+(?:\.\d+)?%|rank|rating|\bxg\b|goals|points|win rate|career|unbeaten|winless/i;

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/**
 * One reason line: the Swarm's item as delivered (a leading "Findings:" label dropped), or, for a long paragraph, its
 * text up to the first sentence end after 60 characters (so "St. Louis" is never cut at "St.").
 */
const short = (s: string) => {
  const x = s.trim().replace(/^(?:findings|facts?|evidence)\s*:\s*/i, "");
  if (x.length <= 240) return x;
  const re = /[.!?](?=\s+\S)/g; let m: RegExpExecArray | null;
  while ((m = re.exec(x))) if (m.index >= 60) return x.slice(0, m.index + 1);
  return (sentences(x)[0] ?? x).trim();
};
/** Not a reason: a bare link, an event id or start line, a run log line about which specialist took part, a fragment. */
const NOISE = /^(?:alternative|alt\.?) #\d|^primary forecast:|^observed \d{4}-\d{2}-\d{2}|^https?:\/\/\S+$|^start \d{4}-\d{2}-\d{2}|\b[a-z]+:espn:\d+|participated:\s*(?:yes|no)|as recorded in specialist|exact build not exposed/i;
const usable = (s: string) => s.length >= 25 && !NOISE.test(s);
/** The Swarm's research-process notes ("Stage 1 …", "this review concurs", "Recheck rejects …") never fill reasons 1–4. */
const PROCESS = /\bstage \d\b|\breview(?:er|ed)?\b|\bspecialist\b|\brecheck|\bsnapshots?\b|\bmethodolog|\battribut|\bthis assignment\b|\bre-?observed\b/i;
/**
 * V22.1: the delivered event's labelled notes (Markdown labels and structured topic fields) that feed a reason first:
 * the verified baseline for form, matchup notes for head-to-head, goaltending/tactics for edges and availability for news.
 */
const NOTE_FOR: Record<"form" | "h2h" | "edge" | "news", RegExp> = {
  form: /^(?:statistics and form|verified (?:descriptive )?baseline|(?:recent )?form|statistics|stats|records?|fighter records?|momentum)\b/i,
  h2h: /^(?:matchups?|head[- ]to[- ]head|h2h|previous meetings?|style matchup)\b/i,
  edge: /^(?:goaltending|goalies?(?: and [a-z ]+)?|pitching|starting pitchers?|tactics?|strengths?(?: and weaknesses)?|striking|grappling|edges?)\b/i,
  news: /^(?:injuries and availability|availability|injur(?:y|ies)(?: and [a-z ]+)?|lineups?|team news|news|weather|rest and schedule|weigh-?ins?|fitness|conditions)\b/i,
};
/** Notes that are method, review or price-process commentary: their sentences never fill reasons 1–4. */
const PROCESS_NOTE = /review|challenge|disagree|price (?:history|movement)|sensitivity|^stage \d|specialist|outcome table|markets checked|^risks?$|main risk|^tier$|^probability$|^confidence$|^verdict$/i;
/** A labelled note's text as up to two short lines (sentences joined to ~220 characters; bare link labels dropped). */
function noteLines(text: string): string[] {
  // Only neighbouring sentences are joined, so every line is a contiguous passage of the delivered note.
  const ok = (x: string) => x.length >= 12 && !PROCESS.test(x) && /\d|\b(?:is|are|was|were|has|have|had|remains?|returns?|confirmed|reported|out|likely)\b/i.test(x);
  const out: string[] = []; let cur = "";
  const flush = () => { if (cur && out.length < 2) out.push(cur); cur = ""; };
  for (const x of sentences(text).map((y) => y.trim())) {
    if (out.length >= 2) break;
    if (!ok(x)) { flush(); continue; }
    if (cur && (cur + " " + x).length > 220) flush();
    cur = cur ? `${cur} ${x}` : x;
  }
  flush();
  return out;
}

/** The five reasons of one event, always five sections in the brief's order. */
export function fiveReasons(t: Tr, ev: EventPicks): Reason[] {
  const e = ev.e, kind = sportKind(e), titles = REASON_TITLES[kind];
  const used = new Set<string>();
  const take = (list: string[], test: (s: string) => boolean, max = 2) => {
    const out: string[] = [];
    // An item the report split after an abbreviation ("… St." + "Louis …") is joined back before use.
    const joined = list.reduce<string[]>((a, x) => { const p = a[a.length - 1]; if (p && /\b(?:St|Mt|Mr|Dr|vs|No|Jr|Sr)\.$/.test(p.trim())) a[a.length - 1] = `${p.trim()} ${x.trim()}`; else a.push(x); return a; }, []);
    const items = joined.filter((x) => !cut(x)).map(short).filter(usable);
    for (const s of [...items.filter((x) => !PROCESS.test(x)), ...items.filter((x) => PROCESS.test(x))]) {
      if (out.length >= max) break;
      const k = key(s);
      // A sentence already shown inside a longer delivered paragraph (or the reverse) is the same evidence.
      if (!k || used.has(k) || [...used].some((u) => u.includes(k) || k.includes(u)) || !test(s)) continue;
      used.add(k); out.push(s);
    }
    return out;
  };
  const { momentum, injuries, support, against, risks } = e.topics;
  // A sentence the report's parser cut after an abbreviation ("… the same St." / "Louis performance …") is a fragment
  // in both halves; neither half is shown as a reason (the whole sentence stays in the complete analysis).
  const ABBR = /\b(?:St|Mt|Mr|Dr|vs|No|Jr|Sr)\.$/;
  const all = [...momentum, ...e.findings, ...support, ...against, ...injuries, ...risks].map((x) => x.trim());
  const heads = all.filter((x) => ABBR.test(x)).map((x) => x.slice(-25));
  const md = e.md ?? "";
  const cut = (x: string) => {
    if (ABBR.test(x) || heads.some((h) => md.includes(`${h} ${x.trim().slice(0, 25)}`))) return true;
    const i = md.indexOf(x.trim().slice(0, 25));
    return i > 3 && /\b(?:St|Mt|Mr|Dr|vs|No|Jr|Sr)\.\s$/.test(md.slice(Math.max(0, i - 6), i));
  };
  // V22.1: method, review and price-process commentary is excluded from reasons 1–4 (the full analysis keeps it).
  const procText = e.notes.filter((n) => PROCESS_NOTE.test(n.label.trim())).map((n) => key(n.text)).join(" \n ");
  const isProc = (x: string) => PROCESS.test(x) || (!!procText && key(x).length >= 20 && procText.includes(key(x).slice(0, 60)));
  const pool = [...momentum, ...e.findings, ...support, ...against, ...injuries].filter((x) => !isProc(x));
  // The structured field and its Markdown twin (same text plus source labels) count once: the shorter, cleaner one.
  const notesFor = (k: keyof typeof NOTE_FOR) => e.notes.filter((n) => NOTE_FOR[k].test(n.label.trim())).sort((a, b) => a.text.length - b.text.length)
    .filter((n, i, a) => !a.slice(0, i).some((o) => key(n.text).startsWith(key(o.text).slice(0, 40)))).flatMap((n) => noteLines(n.text)).filter((x) => !isProc(x));
  const any = () => true;
  const fill = (...steps: [string[], (s: string) => boolean, number?][]) => steps.reduce<string[]>((acc, [l, f, n]) => (acc.length >= 2 ? acc : [...acc, ...take(l, f, Math.min(n ?? 2, 2 - acc.length))]), []);
  // 2 and 4 are claimed first so a head-to-head or injury sentence lands in its own section, not in "recent form".
  const h2h = fill([notesFor("h2h"), any], [pool, (s) => H2H.test(s) || ((kind === "combat" || kind === "field") && MATCHUP.test(s))]);
  // Each section takes at most two lines; a later source only fills what the earlier one left, so nothing is claimed
  // (and hidden from the other sections) without being shown.
  const clean = (l: string[]) => l.filter((x) => !isProc(x));
  const news = fill([notesFor("news"), any], [clean(injuries), any], [pool, (s) => NEWS.test(s)]);
  const form = fill([notesFor("form"), any], [clean(momentum), (s) => !H2H.test(s)], [pool, (s) => FORM.test(s) && !NEWS.test(s)]);
  const edge = kind === "combat" ? fill([notesFor("edge"), any, 1], [pool, (s) => EDGE_COMBAT.test(s)], [clean([...support, ...against]), any])
    : fill([notesFor("edge"), any, 1], [clean(support), any, 1], [clean(against), any, 1], [pool, any]);
  const riskNotes = e.notes.filter((n) => /^(?:risks?|main risks?)$/i.test(n.label.trim())).flatMap((n) => sentences(n.text));
  const reviewText = e.notes.filter((n) => /review|challenge|disagree|^stage \d|specialist/i.test(n.label.trim())).map((n) => key(n.text)).join(" \n ");
  const value = valueLines(t, ev, [...riskNotes, ...risks].filter((x) => !cut(x) && !PROCESS.test(x) && !(reviewText && key(x).length >= 20 && reviewText.includes(key(x).slice(0, 60)))));
  const sec = (n: number, k: ReasonKey, lines: string[]): Reason => ({ n, key: k, title: t(titles[k]), lines: lines.length ? lines : [t(NOT_STATED)], stated: lines.length > 0 });
  return [sec(1, "form", form), sec(2, "h2h", h2h), sec(3, "edge", edge), sec(4, "news", news), sec(5, "value", value)];
}

/** Reason 5: likelihood, price and value of the best-supported option, its confidence (evidence strength) and main risk. */
function valueLines(t: Tr, ev: EventPicks, risks: string[]): string[] {
  const best = ev.picks[0];
  const out: string[] = [];
  if (best) {
    out.push(calcText(t, best, ev)[0]);
    if (!best.odds) out.push(t("Odds not recorded in the report, so value cannot be computed."));
    out.push(confShown(t, best) === t("Confidence not stated") ? t("Confidence not stated by the Swarm for this pick.") : t("{c}: how strong the evidence is, not the chance of winning.", { c: confShown(t, best) }));
  }
  const rs = risks.map((x) => short(x).replace(/^main risks?\s*:\s*/i, "")).filter(usable), r = rs[0];
  if (r) out.push(`${t("Main risk")}: ${r}`);
  else if (best) out.push(`${t("Main risk")}: ${altRisk(t, best)}`);
  return out;
}

/** How an alternative differs from the best pick: market, the Swarm's probability gap and the recorded price gap. */
export function altDiff(t: Tr, x: TopPick, best: TopPick): string[] {
  const out: string[] = [];
  const sameMarket = x.market.trim().toLowerCase() === best.market.trim().toLowerCase() && (x.period ?? "") === (best.period ?? "");
  out.push(sameMarket
    ? t("Same market as the best pick with a different line or selection.")
    : t("Different market: {m} instead of {b}.", { m: x.market || t("not stated"), b: best.market || t("not stated") }));
  if (!x.noP && !best.noP) {
    const d = Math.round(Math.abs(x.p - best.p) * 1000) / 10;
    if (d >= 0.1) out.push(x.p < best.p ? t("{d} percentage points less likely than the best pick, by the Swarm's estimate.", { d: d.toFixed(1) })
      : t("{d} percentage points more likely than the best pick, by the Swarm's estimate; it ranks lower on price or risk.", { d: d.toFixed(1) }));
  }
  if (x.odds && best.odds && x.odds.decimal !== best.odds.decimal) {
    const v = { a: decText(x.odds.decimal)!, b: decText(best.odds.decimal)! };
    out.push(x.odds.decimal > best.odds.decimal ? t("Pays more: odds {a} against {b} for the best pick.", v) : t("Pays less: odds {a} against {b} for the best pick.", v));
  }
  return out;
}

/**
 * V22.1: the main risk of one selection in the Swarm's own words: a sentence of its delivered reasoning that states how
 * it loses or what could go wrong (after a "but"), else its delivered settlement rule. The risk class stays in the badge.
 */
const LOSS = /\blos(?:es|e|ing|s) (?:if|on|when|to)\b|\bloses\b|\bloss-state\b|\brefund|\bpush(?:es)?\b|\bvoid\b|\btied?\b|\brisk\b|uncertain|unconfirmed|not confirmed|depends? on\b|\bnegative\b/i;
export const NO_PICK_RISK = "The Swarm did not state a risk specific to this selection.";
export function altRisk(t: Tr, x: TopPick): string {
  for (const w of x.why) for (const s of sentences(w)) {
    if (PROCESS.test(s)) continue;
    const m = /,\s*but\s+(.{12,})$/i.exec(s.trim());
    if (!(m ? LOSS.test(m[1]) : LOSS.test(s) && !/\bprotects?\b|\bwins? if\b|\bcovers?\b/i.test(s))) continue;
    const r = (m ? m[1] : s).trim();
    return r.charAt(0).toUpperCase() + r.slice(1);
  }
  if (x.rule && /\bpush on\b|refund|\bvoid\b|regulation|overtime/i.test(x.rule)) return t("Settles as stated: {r}.", { r: x.rule.replace(/\.$/, "") });
  return t(NO_PICK_RISK);
}

/** What the reader is told when fewer than two alternatives are supported (nothing is invented to fill the slot). */
export function altShortfall(t: Tr, ev: EventPicks): string | undefined {
  const alts = ev.picks.length - 1;
  if (!ev.picks.length || alts >= 2) return undefined;
  if (alts === 1) return t("Only one alternative is supported by the evidence for this event; a second is not invented.");
  return t(ev.picks[0].canonical ? "The Swarm named no supported alternative for this event." : "No other market reached the 40% Swarm probability needed for a supported alternative.");
}

/** Plain-language legend: probability, confidence and odds are three different things. */
export const LEGEND = "Probability is the Swarm's chance the pick wins. Confidence is how strong its evidence is. Odds are the bookmaker's price.";
export const BEST_SUPPORTED = "BEST-SUPPORTED OPTION";
export const LIMITED_HEAD = "Evidence is limited for this event";
export const LIMITED_WITH_PICK = "The Swarm's verdict is NO BET: its evidence is too thin for a full wager recommendation. This is the best-supported option it analysed. Treat it as high risk.";
export const LIMITED_NO_PICK = "No selection is invented. The five reasons below show what the Swarm found; wait for confirmed team or fighter news and live prices before considering a bet on this event.";
export const FIVE_HEAD = "Five reasons behind these picks";
export const BEST_SUPPORTED_SHORT = "Best-supported option";
/**
 * V22.1: the lead of an event's summary row (web at-a-glance and both PDF cover tables): BEST PICK #1, or for weak
 * evidence "Best-supported option" when the Swarm analysed one, else "Evidence is limited for this event". Never NO BET.
 */
export const summaryHead = (t: Tr, x: Pick<EventPicks, "noBet" | "picks">) => (!x.noBet ? t("BEST PICK #1") : x.picks.length ? t(BEST_SUPPORTED_SHORT) : t(LIMITED_HEAD));
