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
import { calcText, confText, riskText, type EventPicks, type TopPick } from "./toppicks";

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
/** The Swarm's research-process notes ("Stage 1 …", "this review concurs") are kept, but after plain evidence. */
const PROCESS = /\bstage \d\b|\breview(?:er)?\b|\bspecialist\b/i;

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
  const pool = [...momentum, ...e.findings, ...support, ...against, ...injuries];
  const any = () => true;
  // 2 and 4 are claimed first so a head-to-head or injury sentence lands in its own section, not in "recent form".
  const h2h = take(pool, (s) => H2H.test(s) || ((kind === "combat" || kind === "field") && MATCHUP.test(s)));
  // Each section takes at most two lines; a later source only fills what the earlier one left, so nothing is claimed
  // (and hidden from the other sections) without being shown.
  const fill = (...steps: [string[], (s: string) => boolean, number?][]) => steps.reduce<string[]>((acc, [l, f, n]) => (acc.length >= 2 ? acc : [...acc, ...take(l, f, Math.min(n ?? 2, 2 - acc.length))]), []);
  const news = fill([injuries, any], [pool, (s) => NEWS.test(s)]);
  const form = fill([momentum, (s) => !H2H.test(s)], [pool, (s) => FORM.test(s) && !NEWS.test(s)]);
  const edge = kind === "combat" ? fill([pool, (s) => EDGE_COMBAT.test(s)], [[...support, ...against], any])
    : fill([support, any, 1], [against, any, 1], [pool, any]);
  const value = valueLines(t, ev, risks.filter((x) => !cut(x)));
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
    out.push(t("{c}: how strong the evidence is, not the chance of winning.", { c: confText(t, best.confidence) }));
  }
  const rs = risks.map((x) => short(x).replace(/^main risks?\s*:\s*/i, "")).filter(usable), r = rs.find((x) => !PROCESS.test(x)) ?? rs[0];
  if (r) out.push(`${t("Main risk")}: ${r}`);
  else if (best) out.push(`${t("Main risk")}: ${riskText(t, best)}`);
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

/** The main risk of an alternative: the site's risk class and its stated causes (probability, range, confidence, price). */
export const altRisk = (t: Tr, x: TopPick) => riskText(t, x);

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
