/**
 * V19 picks board. Every event shows BEST PICK #1 (large probability ring, odds, confidence, risk and the Swarm's
 * reasons) and up to two ranked alternatives with probability bars. The PDF draws the same `reportPicks` result with the
 * same text helpers (toppicks.ts), so both formats carry identical picks, figures and reasons.
 */
import { useState, type CSSProperties } from "react";
import { useT } from "./i18n";
import { timeFmt } from "./games";
import { colorOf } from "./reportdash";
import type { SwarmMeta } from "./reportdoc";
import { BEST_SUPPORTED, FIVE_HEAD, LEGEND, LIMITED_HEAD, LIMITED_NO_PICK, LIMITED_WITH_PICK, altDiff, altRisk, altShortfall, fiveReasons, summaryHead } from "./reasons";
import { CANON_RULE, RANK_RULE, MARKET_GROUPS, MARKET_GROUP_LABEL, evText, forecastOnly, settlementText, marketGroup, signed, calcText, confNote, confShown, confStated, confText, isDnb, label, oddsText, pctText, pickPct, rankTitle, reasonText, riskShown, riskText, riskWord, valueText, type Conf, type EventPicks, type PicksSummary, type TopPick } from "./toppicks";

const when = (s?: string) => (!s ? "" : Number.isNaN(Date.parse(s)) ? s : timeFmt(s));
const confCls = (c: Conf) => `conf-${c.toLowerCase()}`;

/** V22.1: the Swarm's stated confidence rating; a value the site only derived reads "Confidence not stated". */
export function ConfBadge({ c, x }: { c: Conf; x?: Pick<TopPick, "confidenceDerived" | "noP" | "confidence"> }) {
  const t = useT();
  if (x && !confStated(x)) return <span className="cbadge conf-none">{confShown(t, x)}</span>;
  return <span className={`cbadge ${confCls(c)}`}>{confText(t, c)}</span>;
}

function Hero({ x, ev, title }: { x: TopPick; ev: EventPicks; title?: string }) {
  const t = useT();
  return (
    <div className="pk-hero">
      {x.noP ? <div className="pk-ring num" style={{ "--p": 0 } as CSSProperties} role="img" aria-label={t("Probability not stated")}><span aria-hidden="true">–</span></div>
        : <div className="pk-ring num" style={{ "--p": x.p } as CSSProperties} role="img" aria-label={t("Estimated winning probability {p}", { p: pctText(x.p) })}><span>{pctText(x.p)}</span></div>}
      <div className="pk-main">
        <p className="pk-rank"><span className={forecastOnly(ev, x) ? "vchip vchip-no" : "pk-flag"}>{forecastOnly(ev, x) ? t("NO BET") : title ?? rankTitle(t, 1)}</span></p>
        <p className="pk-label">{label(x)}</p>
        {forecastOnly(ev, x) && <p className="fine">{t("Primary Swarm prediction")}</p>}
        {settlementText(x) && <p className="fine">{settlementText(x)}</p>}
        <div className="pk-badges"><ConfBadge c={x.confidence} x={x} /><span className={`risk risk-${x.risk}`}>{x.riskStated ? `${t("Risk")}: ${x.riskStated}` : riskShown(t, x)}</span><VerdictChip e={ev.e} />{x.tierStated && <span className="tchip">{x.tierStated.replace(/-/g, " ").toUpperCase()}</span>}</div>
        <Compare x={x} />
      </div>
      <dl className="pk-fig">
        <div><dt>{t("Winning probability")}</dt><dd className="num">{pickPct(t, x)}{x.range && <span className="fine"> ({pctText(x.range[0])}–{pctText(x.range[1])})</span>}</dd></div>
        <div><dt>{t("Odds")}</dt><dd className="num">{oddsText(t, x)}</dd></div>
        <div><dt>{t("Value")}</dt><dd className={`num ${x.ev === undefined ? "" : x.ev >= 0 ? "good-t" : "bad-t"}`}>{valueText(t, x)}</dd></div>
        <div><dt>{t("Risk")}</dt><dd>{riskText(t, x)}</dd></div>
      </dl>
      <p className="fine pk-legend">{t(LEGEND)}</p>
      <div className="pk-why">
        <h4>{t("Why the Swarm selected this pick")}</h4>
        <ul className={x.why.length ? undefined : "muted"}>{reasonText(t, x).map((w, i) => <li key={i}>{w}</li>)}</ul>
        <h4>{t(x.canonical ? "The numbers behind it" : "Ranking calculation")}</h4>
        <ul className="pk-calc">{calcText(t, x, ev).map((w, i) => <li key={i}>{w}</li>)}</ul>
        <p className="fine">{confNote(t, x)}{x.odds && <> · {t("Observed {d}", { d: when(x.odds.at) })}{x.odds.url && <> · <a href={x.odds.url} target="_blank" rel="noreferrer">{t("Odds source")}</a></>}</>}{!x.odds && (x.historical ?? x.untimed)?.url && <> · <a href={(x.historical ?? x.untimed)!.url} target="_blank" rel="noreferrer">{t("Odds source")}</a></>}</p>
      </div>
    </div>
  );
}

function Alt({ x, ev, color, best }: { x: TopPick; ev: EventPicks; color: string; best?: TopPick }) {
  const t = useT();
  const diff = best && best !== x ? altDiff(t, x, best) : [];
  return (
    <li className="pk-alt">
      <div className="pk-alt-head">
        <span className="pk-alt-n num" aria-hidden="true">{x.rank}</span>
        <div className="pk-alt-t"><p className="fine">{rankTitle(t, x.rank)}{forecastOnly(ev, x) && <> · {t("NO BET")}</>}</p><p className="strong">{label(x)}</p></div>
        <span className="pk-alt-p num">{pctText(x.p)}</span>
      </div>
      <div className="pbar" role="img" aria-label={t("Estimated winning probability {p}", { p: pctText(x.p) })} style={{ "--c": color, "--p": x.p } as CSSProperties}><span className="pbar-fill" /></div>
      <p className="fine num">{oddsText(t, x)} · {valueText(t, x)} · <ConfBadge c={x.confidence} x={x} /> · <span className={`risk risk-${x.risk}`}>{riskWord(t, x.risk)}</span></p>
      <p className="pk-alt-h">{t("Why it is worth considering")}</p>
      <ul className={`pk-alt-why${x.why.length ? "" : " muted"}`}>{reasonText(t, x).map((w, i) => <li key={i}>{w}</li>)}</ul>
      {diff.length > 0 && <><p className="pk-alt-h">{t("How it differs from the best pick")}</p>
        <ul className="pk-alt-why pk-diff">{diff.map((w, i) => <li key={i}>{w}</li>)}</ul></>}
      <p className="pk-alt-risk"><span className="strong">{t("Main risk")}:</span> {altRisk(t, x)}</p>
      <p className="pk-alt-h">{t(x.canonical ? "The numbers behind it" : "Ranking calculation")}</p>
      <ul className="pk-alt-why pk-calc">{calcText(t, x, ev).map((w, i) => <li key={i}>{w}</li>)}</ul>
    </li>
  );
}

export function EventPicksCard({ x, onGo, heading = true }: { x: EventPicks; onGo?: (n: number) => void; heading?: boolean }) {
  const t = useT();
  const color = colorOf(x.e.league);
  const [best, ...alts] = x.picks;
  return (
    <li className="pk-ev" style={{ "--c": color } as CSSProperties}>
      {heading && <div className="pk-ev-head">
        <span className="bb-rank num" aria-label={x.rank ? t("Rank {n}", { n: x.rank }) : undefined}>{x.rank ?? "–"}</span>
        <div className="bb-ev"><h3 className="bb-title">{x.e.label}</h3><p className="fine">{(x.e.sport ?? x.e.league ?? t("Event")).toUpperCase()}{x.e.start ? ` · ${when(x.e.start)}` : ""} · {t("{n} markets analysed", { n: x.markets })}</p></div>
      </div>}
      {/* V22: weak evidence never ends on a bare NO BET headline: the best-supported option the Swarm analysed leads,
          labelled with its limitation; with no option at all, the limitation and the five reasons give the guidance. */}
      {x.noBet ? <>
        <NoBetNote x={x} />
        {best && <Hero x={best} ev={x} title={t(BEST_SUPPORTED)} />}
        {alts.length > 0 && <ol className="pk-alts" aria-label={t("Ranked alternatives")}>{alts.map((a) => <Alt key={a.key} x={a} ev={x} color={color} best={best} />)}</ol>}
      </> : best ? <>
        <Hero x={best} ev={x} />
        {alts.length > 0 && <ol className="pk-alts" aria-label={t("Ranked alternatives")}>{alts.map((a) => <Alt key={a.key} x={a} ev={x} color={color} best={best} />)}</ol>}
      </> : <UnavailableNote missing={!!x.e.missing} gap={x.gap} />}
      {best && altShortfall(t, x) && <p className="fine pk-short">{altShortfall(t, x)}</p>}
      {(best || x.noBet) && <FiveReasons x={x} />}
      {onGo && <button type="button" className="btn ghost small no-print" onClick={() => onGo(x.e.n)}>{t("View full analysis")}</button>}
    </li>
  );
}

/** V22: the five numbered reasons (same helper as the PDF), adapted to the sport; empty sections say so. */
export function FiveReasons({ x }: { x: EventPicks }) {
  const t = useT();
  const rs = fiveReasons(t, x).filter((reason) => reason.stated);
  if (!rs.length) return null;
  return (
    <section className="pk-five" aria-label={`${t(FIVE_HEAD)} · ${x.e.label}`}>
      <h4 className="pk-five-h">{t(FIVE_HEAD)}</h4>
      <ol className="pk-five-list">{rs.map((r, index) => <li key={r.key} className={r.stated ? undefined : "is-empty"}>
        <span className="pk-five-n num" aria-hidden="true">{index + 1}</span>
        <div className="pk-five-b"><p className="strong">{r.title}</p>{r.lines.map((l, i) => <p key={i} className={r.stated ? undefined : "muted"}>{l}</p>)}</div>
      </li>)}</ol>
    </section>
  );
}

/** V19.1: an event without a delivered Swarm probability: no pick and no betting verdict, only the delivery gap. */
export function UnavailableNote({ missing, gap }: { missing: boolean; gap?: string }) {
  const t = useT();
  if (gap) return <p className="note warn"><span className="strong">{t("Original forecast could not be recovered")}</span> · {t("The Swarm declared a forecast for this event that could not be read from the verified report, so nothing is shown in its place. Download the original report to read it.")}</p>;
  return <p className="note"><span className="strong">{t("Analysis unavailable")}</span> · {missing ? t("No analysis was delivered for this purchased event.") : t("The delivered report has no Swarm probability for this event, so no pick is shown rather than an invented one.")}</p>;
}

/** V21.1: the Swarm's explicit NO BET (insufficient evidence) with its stated reason; no primary is made up. */
export function NoBetNote({ x }: { x: EventPicks }) {
  const t = useT();
  return (
    <div className="pk-nobet" role="note">
      <p className="strong pk-nobet-h">{t(LIMITED_HEAD)}</p>
      <p className="fine">{t("The Swarm found insufficient evidence for a primary forecast on this event.")} <span className="vchip vchip-no">{t("Swarm verdict")}: {t("NO BET")}</span></p>
      {x.noBet?.reason && <p className="fine">{t("Reason given by the Swarm: {r}", { r: x.noBet.reason })}</p>}
      <p className="fine">{t(x.picks.length ? LIMITED_WITH_PICK : LIMITED_NO_PICK)}</p>
    </div>
  );
}

/** V21: the Swarm's stated event verdict (BET / NO BET) as delivered; never rewritten. */
export function VerdictChip({ e }: { e: EventPicks["e"] }) {
  const t = useT();
  const v = e.canon?.eventVerdict ?? (e.tier === "no-bet" ? "NO BET" : undefined);
  if (!v) return null;
  const no = /no[ -_]?bet|no[ -_]?pick/i.test(v);
  return <span className={`vchip ${no ? "vchip-no" : "vchip-bet"}`}>{t("Swarm verdict")}: {no ? t("NO BET") : /^bet$/i.test(v.trim()) ? t("BET") : v}</span>;
}

/** V21: the Swarm's probability next to the bookmaker's implied probability (1 ÷ decimal), only when a price exists. */
export function Compare({ x }: { x: TopPick }) {
  const t = useT();
  // V22.1: a draw-no-bet price breaks even on non-draw outcomes only, so it is not charted against the unconditional win.
  if (x.noP || x.implied === undefined || isDnb(x)) return null;
  const rows: [string, number, string][] = [[t("Swarm"), x.p, "cmp-swarm"], [t("Bookmaker implied"), x.implied, "cmp-book"]];
  return (
    <div className="cmp" role="group" aria-label={t("Swarm versus bookmaker probability")}>
      {rows.map(([k, v, c]) => <div key={k} className="cmp-row"><span className="fine">{k}</span><span className={`cmp-bar ${c}`} style={{ "--p": v } as CSSProperties}><span /></span><span className="num">{pctText(v)}</span></div>)}
    </div>
  );
}

/** V21: executive summary of the Swarm's original primary forecasts, in the Swarm's order, with its stated limitations. */
function Summary({ s, warning }: { s: PicksSummary; warning?: string }) {
  const t = useT();
  const rows = s.events.filter((x) => x.status !== "undelivered");
  if (!rows.length) return null;
  return (
    <details className="rpanel xsum">
      <summary><span>{t("Your forecasts at a glance")}</span><span className="fine num">{t("{n} events", { n: rows.length })}</span></summary>
      <div className="rpanel-body">
      <ol className="xsum-list">
        {rows.map((x) => { const p = x.picks[0], head = summaryHead(t, x); if (!p) return (
          <li key={x.e.n}>
            <span className="bb-rank num" aria-hidden="true">{x.rank ?? "–"}</span>
            <div className="xsum-t"><p className="strong">{head}</p><p className="fine">{x.e.label}{x.e.start ? ` · ${when(x.e.start)}` : ""}</p></div>
            <div className="xsum-f num"><span className="fine">{x.noBet?.reason ?? t("The Swarm found insufficient evidence for a primary forecast on this event.")}</span><span className="xsum-b"><VerdictChip e={x.e} /></span></div>
          </li>);
          return (
          <li key={x.e.n}>
            <span className="bb-rank num" aria-hidden="true">{x.rank ?? "–"}</span>
            <div className="xsum-t">{x.noBet && <p className="fine">{head}</p>}<p className="strong">{label(p)}</p><p className="fine">{x.e.label}{x.e.start ? ` · ${when(x.e.start)}` : ""}</p>{x.noBet && <p className="fine">{t(LIMITED_HEAD)}{x.noBet.reason ? ` · ${x.noBet.reason}` : ""}</p>}</div>
            <div className="xsum-f num"><span className="xsum-p">{pickPct(t, p)}</span><span className="fine">{p.odds ? oddsText(t, p) : t("Odds not recorded")}{p.ev !== undefined ? ` · EV ${evText(p)}` : ""}</span><span className="xsum-b"><ConfBadge c={p.confidence} x={p} /><VerdictChip e={x.e} /></span></div>
          </li>); })}
      </ol>
      <p className="fine xsum-lim">{warning ? <><span className="strong">{t("Swarm warning")}:</span> {warning} </> : null}{t("Probabilities are the Swarm's estimates, not certainties. No pick is guaranteed and losses are possible.")}</p>
      </div>
    </details>
  );
}

/** V21: the delivered parlay disclosure: independence-assumed probability, joint bounds and a theoretical (never executable) price. */
function Parlay({ p }: { p?: Record<string, unknown> }) {
  const t = useT();
  if (!p) return null;
  const n = (k: string) => (typeof p[k] === "number" && Number.isFinite(p[k] as number) ? (p[k] as number) : undefined);
  const ind = n("independenceAssumedProbability"), prod = n("productOfSingleDecimals"), tev = n("theoreticalEvAtProductPrice");
  const fb = Array.isArray(p.frechetJointBounds) && p.frechetJointBounds.length === 2 && p.frechetJointBounds.every((v) => typeof v === "number") ? (p.frechetJointBounds as [number, number]) : undefined;
  return (
    <details className="rpanel">
      <summary><span>{t("Combining picks (parlay)")}</span></summary>
      <div className="rpanel-body">
        {typeof p.status === "string" && <p className="note warn">{p.status}</p>}
        <dl className="pk-sum">
          {ind !== undefined && <div><dt>{t("All win, if independent")}</dt><dd className="num">{pctText(ind)}</dd></div>}
          {fb && <div><dt>{t("Possible range with correlation")}</dt><dd className="num">{pctText(fb[0])}–{pctText(fb[1])}</dd></div>}
          {prod !== undefined && <div><dt>{t("Theoretical combined odds (not executable)")}</dt><dd className="num">{prod.toFixed(2)}{tev !== undefined ? ` · EV ${signed(tev)}` : ""}</dd></div>}
        </dl>
        {typeof p.warning === "string" && <p className="fine">{p.warning}</p>}
        <p className="fine">{t("Cross-book prices are illustrations only and cannot be placed as one bet. A parlay is never required.")}</p>
      </div>
    </details>
  );
}

type Fv = { sport: string; conf: string; risk: string; market: string };
const sportOf = (x: EventPicks) => (x.e.sport ?? x.e.league ?? "").toLowerCase();
/** V21.1: the Market filter reads the primary's validated market kind (structured kind first, then the plain label). */
const familyKey = (x: EventPicks) => (x.picks[0] && !x.noBet ? marketGroup(x.picks[0]) : "");
/** V21.1: the events a set of filters shows (by event number), applied before any grouping, keeping the Swarm's order. */
export function filterEvents(s: PicksSummary, f: { sport: string; conf: string; risk: string; market: string }) {
  return s.events.filter((x) => (!f.sport || sportOf(x) === f.sport) && (!f.conf || (x.picks[0] && (f.conf === "unstated" ? !confStated(x.picks[0]) : confStated(x.picks[0]) && x.picks[0].confidence === f.conf))) && (!f.risk || x.picks[0]?.risk === f.risk) && (!f.market || familyKey(x) === f.market));
}
export function PicksBoard({ s, onGo, swarm, onFilter }: { s: PicksSummary; onGo?: (n: number) => void; swarm?: SwarmMeta; onFilter?: (visible: number[] | null) => void }) {
  const t = useT();
  const [f, setF] = useState<Fv>({ sport: "", conf: "", risk: "", market: "" });
  const n = s.events.length;
  // V21: filters only hide events; every event keeps the Swarm's rank number and order.
  const opts = (k: (x: EventPicks) => string) => [...new Set(s.events.map(k).filter(Boolean))];
  const sports = opts(sportOf), fams = MARKET_GROUPS.filter((g) => s.events.some((x) => familyKey(x) === g));
  const list = filterEvents(s, f);
  const setFilter = (nf: Fv) => { setF(nf); const any = nf.sport || nf.conf || nf.risk || nf.market; onFilter?.(any ? filterEvents(s, nf).map((x) => x.e.n) : null); };
  const sel = (k: keyof Fv, name: string, values: [string, string][]) => values.length > 1 && (
    <label className="fsel"><span className="fine">{name}</span>
      <select value={f[k]} onChange={(ev) => setFilter({ ...f, [k]: ev.target.value })}><option value="">{t("All")}</option>{values.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>);
  const canonical = s.events.some((x) => x.picks[0]?.canonical);
  return (
    <section className="pboard" aria-labelledby="pk-h">
      <h2 id="pk-h" className="sr">{t("Swarm picks")}</h2>
      <Summary s={s} warning={swarm?.warning} />
      {n > 1 && <div className="bb-filter fbar no-print" role="group" aria-label={t("Filter events")}>
        {sel("sport", t("Sport"), sports.map((v) => [v, v.toUpperCase()]))}
        {sel("conf", t("Confidence"), [...(["HIGH", "MODERATE", "LOW"] as const).filter((c) => s.events.some((x) => x.picks[0] && confStated(x.picks[0]) && x.picks[0].confidence === c)).map((c) => [c, confText(t, c)] as [string, string]),
          ...(s.events.some((x) => x.picks[0] && !confStated(x.picks[0])) ? [["unstated", t("Confidence not stated")] as [string, string]] : [])])}
        {sel("risk", t("Risk"), (["low", "moderate", "high"] as const).filter((r) => s.events.some((x) => x.picks[0]?.risk === r)).map((r) => [r, riskWord(t, r)]))}
        {sel("market", t("Market"), fams.map((v) => [v, t(MARKET_GROUP_LABEL[v])]))}
        <p className="fine num fcount" aria-live="polite">{t("{a} of {n} events shown", { a: list.length, n })}</p>
      </div>}
      {list.length ? <ol className="pk-list">{list.map((x) => <EventPicksCard key={x.e.n} x={x} onGo={onGo} />)}</ol> : <p className="muted">{t("No events match these filters.")}</p>}
      <Parlay p={swarm?.parlay} />
      <details className="rpanel bb-sum">
        <summary><span>{t(canonical ? "How to read these forecasts" : "How picks are ranked and important warnings")}</span></summary>
        <div className="rpanel-body">
          <p className="fine">{t(canonical ? CANON_RULE : RANK_RULE)}</p>
          <ul className="said">
            <li>{t("Probability is how likely the Swarm thinks a pick wins. Confidence is how strong its evidence is. Risk is how much could go wrong. Value (EV) compares probability with the price: a likely pick can still be poor value.")}</li>
            <li>{t("Odds are recorded snapshots from the report. Check the live price before betting: expected value changes with the price.")}</li>
            {s.withPick > 1 && <li>{t("Selections on the same day or league can be correlated; combining them raises risk.")}</li>}
            <li>{t("Bet only what you can afford to lose. 18+ only.")}</li>
          </ul>
        </div>
      </details>
    </section>
  );
}

/** The picks on each match card: the same three picks as the board, in one compact list. */
export function CardPicks({ x }: { x?: EventPicks }) {
  const t = useT();
  if (!x) return null;
  if (!x.picks.length) return <UnavailableNote missing={!!x.e.missing} />;
  return (
    <ol className="pk-card" aria-label={t("Swarm picks")}>
      {x.picks.map((p) => <li key={p.key} className={p.rank === 1 ? "is-best" : undefined}>
        <span className="fine">{rankTitle(t, p.rank)}</span>
        <span className="strong">{label(p)}</span>
        <span className="num pk-card-p">{pickPct(t, p)}</span>
        <span className="fine num pk-card-m">{oddsText(t, p)} · <ConfBadge c={p.confidence} x={p} /> · <span className={`risk risk-${p.risk}`}>{riskWord(t, p.risk)}</span></span>
      </li>)}
    </ol>
  );
}
