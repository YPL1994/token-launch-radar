// The token radar's model: one sealed snapshot in, one ranked board out.
//
// What it does, in one paragraph: the board ranks pre-token protocols by the
// expected value of their launch, curve x odds. The curve is a Huber-robust
// log-log fit of market cap on TVL over the 128 tokened peers with a positive
// market cap: it says what a token would be worth if the protocol launched one
// at its size. The odds are a ridge-regularised logistic fit of whether a
// protocol with a given record has a token at all, read as 12-month launch
// odds: size, growth, age and chain count, their nonlinear terms, listing
// cohort, and smoothed target encodings of category and chains (the
// encodings are recomputed inside every validation fold, never from the
// held-out row). Both terms are
// chosen by leave-one-out validation, never by in-sample fit, and both are
// reported with their held-out numbers on the dashboard, including the tests
// that failed: the size curve does not transfer across listing cohorts
// (walk-forward R2 near zero), so the board shows bootstrap rank ranges
// instead of false precision. No protocol name is ever special-cased in the
// fit, the ranking or the economics: the two integrity notes in
// INTEGRITY_NOTES are dashboard annotations only and change no number.
//
// Validation (computed at runtime from the snapshot, reported in data.js):
//   curve LOO: refit leaving each tokened peer out, R2 on log market cap +
//     median absolute percentage error.
//   curve WF: fit on protocols listed before 2024-01-01, tested on those
//     listed after.
//   odds LOO: same leave-one-out, AUC + Brier score.
//   odds WF: fit before 2024-01-01, tested after (unlisted included).
//   bootstrap: 200 seeded resamples of the peers, refit both terms, rank
//     5th/95th percentile per row.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  /** Huber tuning constant for the size curve. */
  huber_k: number;
  /** Growth is clamped to this range (per cent) before it enters the odds. */
  growth_floor: number;
  growth_cap: number;
  /** Age in days used when listed_at is unknown (the median known age). */
  unknown_age_days: number;
  /** Share of a launch's value assumed to reach farmers (stated on the page). */
  farmer_share: number;
  /** Farmers assumed to split the farmer pool: the per-farmer share is the
      pool divided by this count, never the whole pool to one farmer. */
  farmers_sharing_pool: number;
  /** Net $/hour a farm must clear to earn a "farm" verdict (stated on the page). */
  hurdle_usd_per_hour: number;
  /** Bootstrap resamples for rank ranges. */
  bootstrap_reps: number;
  /** Fixed seed: the bootstrap is deterministic. */
  bootstrap_seed: number;
  /** Ridge penalty on the odds logistic fit (intercept unpenalised). */
  odds_ridge: number;
  /** Smoothing count for category/chain target encodings in the odds. */
  odds_te_alpha: number;
}

export const MODEL: ModelConstants = {
  huber_k: 1.345,
  growth_floor: -60,
  growth_cap: 120,
  unknown_age_days: 677,
  farmer_share: 0.05,
  farmers_sharing_pool: 10000,
  hurdle_usd_per_hour: 20,
  bootstrap_reps: 200,
  bootstrap_seed: 20261211,
  odds_ridge: 1.0,
  odds_te_alpha: 30,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

/** How many of the most common chains get their own odds indicator. */
export const ODDS_TOP_CHAINS = 6;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  implied_value_usd: number;
  curve_value_usd: number;
  token_odds_12m: number;
  rank_lo: number;
  rank_hi: number;
  net_usd_per_hour: number;
  farm_verdict: 'farm' | 'skip';
  farm_steps: string[];
  /** Dashboard-only integrity flag; never enters the fit, ranking or economics. */
  integrity_note: string | null;
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  implied_value_usd: number;
  curve_value_usd: number;
  token_odds_12m: number;
  rank_lo: number;
  rank_hi: number;
  net_usd_per_hour: number;
  farm_verdict: 'farm' | 'skip';
  farm_steps: string[];
  integrity_note: string | null;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Held-out validation, computed from the snapshot at runtime. */
export interface Validation {
  curve_n: number;
  curve_intercept: number;
  curve_slope: number;
  curve_loo_r2_log: number;
  curve_loo_median_ape_pct: number;
  curve_wf_train: number;
  curve_wf_test: number;
  curve_wf_r2_log: number;
  curve_wf_median_ape_pct: number;
  odds_n: number;
  odds_pos: number;
  odds_loo_auc: number;
  odds_loo_brier: number;
  odds_wf_train: number;
  odds_wf_test: number;
  odds_wf_auc: number;
  odds_wf_brier: number;
  bootstrap_reps: number;
}

/** How the snapshot's protocols are accounted for on the dashboard. */
export interface Accounting {
  total: number;
  pre_token: number;
  board: number;
  pre_token_excluded: number;
  live_non_cex: number;
  cex: number;
  live_shown: number;
}

/** Everything the dashboard needs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  farmer_share: number;
  farmers_sharing_pool: number;
  hurdle_usd_per_hour: number;
  watchlist_size: number;
  board_size: number;
  live_size: number;
  accounting: Accounting;
  validation: Validation;
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGE_PREFIX = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, and not a wrapped, staked, bridged or exchange product. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  for (const e of EXCHANGE_PREFIX) if (p.name.startsWith(e)) return false;
  return true;
}

// ---------------------------------------------------------------- linear algebra

/** Solve A x = b by Gaussian elimination with partial pivoting. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const m = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[piv]![c]!)) piv = r;
    const tmp = m[c]!;
    m[c] = m[piv]!;
    m[piv] = tmp;
    const pv = m[c]![c]!;
    for (let r = 0; r < n; r++) {
      if (r === c || m[r]![c] === 0) continue;
      const f = m[r]![c]! / pv;
      for (let k = c; k <= n; k++) m[r]![k] = m[r]![k]! - f * m[c]![k]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

/** Weighted least squares. */
function wls(X: number[][], y: number[], w: number[] | null): number[] {
  const k = X[0]!.length;
  const A: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b: number[] = new Array<number>(k).fill(0);
  for (let i = 0; i < X.length; i++) {
    const wi = w === null ? 1 : w[i]!;
    const xi = X[i]!;
    for (let a = 0; a < k; a++) {
      b[a] = b[a]! + wi * xi[a]! * y[i]!;
      for (let c = 0; c < k; c++) A[a]![c] = A[a]![c]! + wi * xi[a]! * xi[c]!;
    }
  }
  return solve(A, b);
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

/** Huber-robust linear fit by iteratively reweighted least squares. */
export function huberFit(X: number[][], y: number[], k = 1.345, iters = 60): number[] {
  let beta = wls(X, y, null);
  for (let it = 0; it < iters; it++) {
    const res = y.map((yi, i) => yi - X[i]!.reduce((s, x, j) => s + beta[j]! * x, 0));
    const mad = median(res.map((r) => Math.abs(r))) || 1e-9;
    const s = 1.4826 * mad;
    const w = res.map((r) => (r === 0 ? 1 : Math.min(1, (k * s) / Math.abs(r))));
    const next = wls(X, y, w);
    const delta = Math.max(...next.map((v, i) => Math.abs(v - beta[i]!)));
    beta = next;
    if (delta < 1e-10) break;
  }
  return beta;
}

function sigmoid(z: number): number {
  const c = Math.max(-30, Math.min(30, z));
  return 1 / (1 + Math.exp(-c));
}

/** Logistic fit by IRLS (Newton) with a ridge penalty (intercept exempt). */
export function logitFit(X: number[][], y: number[], ridge = 0, iters = 50): number[] {
  const k = X[0]!.length;
  const pos = y.reduce((s, v) => s + v, 0);
  const beta: number[] = new Array<number>(k).fill(0);
  beta[0] = Math.log(Math.max(pos, 0.5) / Math.max(y.length - pos, 0.5));
  for (let it = 0; it < iters; it++) {
    const A: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const b: number[] = new Array<number>(k).fill(0);
    for (let i = 0; i < X.length; i++) {
      const xi = X[i]!;
      const z = xi.reduce((s, x, j) => s + beta[j]! * x, 0);
      const p = sigmoid(z);
      const w = Math.max(p * (1 - p), 1e-9) + 1e-6;
      const zz = z + (y[i]! - p) / Math.max(p * (1 - p), 1e-9);
      for (let a = 0; a < k; a++) {
        b[a] = b[a]! + w * xi[a]! * zz;
        for (let c = 0; c < k; c++) A[a]![c] = A[a]![c]! + w * xi[a]! * xi[c]!;
      }
    }
    for (let a = 1; a < k; a++) A[a]![a] = A[a]![a]! + ridge;
    const next = solve(A, b);
    const delta = Math.max(...next.map((v, i) => Math.abs(v - beta[i]!)));
    for (let j = 0; j < k; j++) beta[j] = next[j]!;
    if (delta < 1e-10) break;
  }
  return beta;
}

/** Mann-Whitney AUC. */
export function auc(scores: number[], labels: number[]): number {
  const pos = scores.filter((_, i) => labels[i] === 1);
  const neg = scores.filter((_, i) => labels[i] === 0);
  if (pos.length === 0 || neg.length === 0) return NaN;
  let wins = 0;
  for (const p of pos) for (const n of neg) wins += p > n ? 1 : p === n ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}

export function brier(scores: number[], labels: number[]): number {
  return scores.reduce((s, v, i) => s + (v - labels[i]!) ** 2, 0) / scores.length;
}

/** Deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- features

export interface OddsContext {
  medianAge: number;
  /** Smoothed log-odds of having a token, per category. */
  catEnc: Map<string, number>;
  /** Smoothed log-odds of having a token, per chain. */
  chainEnc: Map<string, number>;
  /** Log-odds prior, used for categories/chains unseen in the fit set. */
  priorLo: number;
  /** Most common chains in the fit set, each with its own indicator. */
  topChains: string[];
}

export interface Fitted {
  curve: number[];
  odds: number[];
  medianAge: number;
  oddsCtx: OddsContext;
}

/** The ODDS_TOP_CHAINS most common chains (ties: first seen wins). */
function topChainsOf(protocols: SnapshotProtocol[]): string[] {
  const count = new Map<string, number>();
  const firstSeen = new Map<string, number>();
  let order = 0;
  for (const p of protocols) {
    for (const c of p.chains) {
      count.set(c, (count.get(c) ?? 0) + 1);
      if (!firstSeen.has(c)) firstSeen.set(c, order++);
    }
  }
  return [...count.keys()]
    .sort((a, b) => count.get(b)! - count.get(a)! || firstSeen.get(a)! - firstSeen.get(b)!)
    .slice(0, ODDS_TOP_CHAINS);
}

/** Target encodings from a fit set only; held-out rows never contribute. */
function oddsContext(protocols: SnapshotProtocol[], asOf: string, alpha: number): OddsContext {
  const ages = protocols.map((p) => ageDays(asOf, p.listed_at)).filter((a): a is number => a !== null);
  const medianAge = median(ages);
  const prior = protocols.reduce((s, p) => s + (isPreToken(p) ? 0 : 1), 0) / protocols.length;
  const enc = (pos: number, n: number): number => {
    const rate = (pos + alpha * prior) / (n + alpha);
    return Math.log(rate / (1 - rate));
  };
  const catPos = new Map<string, number>();
  const catN = new Map<string, number>();
  const chainPos = new Map<string, number>();
  const chainN = new Map<string, number>();
  for (const p of protocols) {
    const yv = isPreToken(p) ? 0 : 1;
    if (p.category !== null) {
      catPos.set(p.category, (catPos.get(p.category) ?? 0) + yv);
      catN.set(p.category, (catN.get(p.category) ?? 0) + 1);
    }
    for (const c of p.chains) {
      chainPos.set(c, (chainPos.get(c) ?? 0) + yv);
      chainN.set(c, (chainN.get(c) ?? 0) + 1);
    }
  }
  const catEnc = new Map([...catN.keys()].map((c) => [c, enc(catPos.get(c)!, catN.get(c)!)] as const));
  const chainEnc = new Map([...chainN.keys()].map((c) => [c, enc(chainPos.get(c)!, chainN.get(c)!)] as const));
  return {
    medianAge,
    catEnc,
    chainEnc,
    priorLo: Math.log(prior / (1 - prior)),
    topChains: topChainsOf(protocols),
  };
}

function growthClipped(p: SnapshotProtocol, model: ModelConstants): number {
  const raw = finite(p.change_7d, 0);
  return Math.min(model.growth_cap, Math.max(model.growth_floor, raw));
}

function ageYears(p: SnapshotProtocol, asOf: string, medianAge: number): number {
  const age = ageDays(asOf, p.listed_at);
  return (age === null ? medianAge : age) / 365.25;
}

function oddsFeatures(p: SnapshotProtocol, asOf: string, ctx: OddsContext): number[] {
  const lt = Math.log(p.tvl_usd);
  const ay = ageYears(p, asOf, ctx.medianAge);
  const g = growthClipped(p, MODEL);
  const chainVals = p.chains.map((c) => ctx.chainEnc.get(c) ?? ctx.priorLo);
  const chainMean = chainVals.length > 0 ? chainVals.reduce((s, v) => s + v, 0) / chainVals.length : ctx.priorLo;
  const chainMax = chainVals.length > 0 ? Math.max(...chainVals) : ctx.priorLo;
  const f: number[] = [
    1, lt, g, ay, Math.log(1 + p.chains.length),
    // Nonlinear terms.
    (lt - 18) ** 2 / 10, Math.log1p(ay), ageDays(asOf, p.listed_at) === null ? 1 : 0,
    Math.max(-0.5, Math.min(0.5, g)), Math.abs(g), g > 0 ? 1 : 0,
    (lt * ay) / 10, Math.log(1 + p.chains.length) ** 2,
    // Listing cohort + record completeness.
    ay < 1 ? 1 : 0, ay >= 1 && ay < 2 ? 1 : 0, ay >= 2 && ay < 4 ? 1 : 0,
    p.change_7d === null ? 1 : 0, p.chains.length,
    // Smoothed target encodings (fit set only).
    (p.category !== null ? ctx.catEnc.get(p.category) : undefined) ?? ctx.priorLo,
    chainMean, chainMax,
  ];
  for (const c of ctx.topChains) f.push(p.chains.includes(c) ? 1 : 0);
  return f;
}

function curveValue(p: SnapshotProtocol, curve: number[]): number {
  return Math.exp(curve[0]! + curve[1]! * Math.log(p.tvl_usd));
}

function tokenOdds(p: SnapshotProtocol, asOf: string, fitted: Fitted): number {
  const f = oddsFeatures(p, asOf, fitted.oddsCtx);
  return sigmoid(f.reduce((s, x, j) => s + fitted.odds[j]! * x, 0));
}

function impliedOf(p: SnapshotProtocol, asOf: string, fitted: Fitted): { implied: number; curve: number; odds: number } {
  const curve = curveValue(p, fitted.curve);
  const odds = tokenOdds(p, asOf, fitted);
  return { implied: Math.max(1, Math.round(curve * odds)), curve, odds };
}

// ---------------------------------------------------------------- validation

function fitAll(snapshot: Snapshot, model: ModelConstants): Fitted {
  const ages = snapshot.protocols.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null);
  const medianAge = median(ages);
  const tokened = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const curve = huberFit(
    tokened.map((p) => [1, Math.log(p.tvl_usd)]),
    tokened.map((p) => Math.log(p.mcap_usd!)),
    model.huber_k,
  );
  const oddsCtx = oddsContext(snapshot.protocols, snapshot.as_of, model.odds_te_alpha);
  const odds = logitFit(
    snapshot.protocols.map((p) => oddsFeatures(p, snapshot.as_of, oddsCtx)),
    snapshot.protocols.map((p) => (isPreToken(p) ? 0 : 1)),
    model.odds_ridge,
  );
  return { curve, odds, medianAge, oddsCtx };
}

function validate(snapshot: Snapshot, model: ModelConstants, fitted: Fitted): Validation {
  const tokened = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const Xc = tokened.map((p) => [1, Math.log(p.tvl_usd)]);
  const yc = tokened.map((p) => Math.log(p.mcap_usd!));
  // Curve LOO.
  const looPred: number[] = [];
  for (let i = 0; i < tokened.length; i++) {
    const Xi = Xc.filter((_, j) => j !== i);
    const yi = yc.filter((_, j) => j !== i);
    const bi = huberFit(Xi, yi, model.huber_k);
    looPred.push(bi[0]! + bi[1]! * Xc[i]![1]!);
  }
  const meanY = yc.reduce((s, v) => s + v, 0) / yc.length;
  const ssTot = yc.reduce((s, v) => s + (v - meanY) ** 2, 0);
  const ssRes = yc.reduce((s, v, i) => s + (v - looPred[i]!) ** 2, 0);
  const curveLooR2 = 1 - ssRes / ssTot;
  const curveLooApe = median(yc.map((v, i) => (Math.abs(Math.exp(looPred[i]!) - Math.exp(v)) / Math.exp(v)) * 100));
  // Curve walk-forward: listed before 2024-01-01 trains, listed after tests.
  const trIdx = tokened.map((p, i) => (p.listed_at !== null && p.listed_at < '2024-01-01' ? i : -1)).filter((i) => i >= 0);
  const teIdx = tokened.map((p, i) => (p.listed_at !== null && p.listed_at >= '2024-01-01' ? i : -1)).filter((i) => i >= 0);
  const bw = huberFit(trIdx.map((i) => Xc[i]!), trIdx.map((i) => yc[i]!), model.huber_k);
  const wfPred = teIdx.map((i) => bw[0]! + bw[1]! * Xc[i]![1]!);
  const wfY = teIdx.map((i) => yc[i]!);
  const wfMean = wfY.reduce((s, v) => s + v, 0) / wfY.length;
  const wfSsTot = wfY.reduce((s, v) => s + (v - wfMean) ** 2, 0);
  const wfSsRes = wfY.reduce((s, v, i) => s + (v - wfPred[i]!) ** 2, 0);
  const curveWfR2 = 1 - wfSsRes / wfSsTot;
  const curveWfApe = median(wfY.map((v, i) => (Math.abs(Math.exp(wfPred[i]!) - Math.exp(v)) / Math.exp(v)) * 100));
  // Odds LOO + walk-forward. Target encodings are recomputed inside each
  // fold from the training rows only, so no held-out label leaks in.
  const yo = snapshot.protocols.map((p) => (isPreToken(p) ? 0 : 1));
  const looP: number[] = [];
  for (let i = 0; i < snapshot.protocols.length; i++) {
    const rest = snapshot.protocols.filter((_, j) => j !== i);
    const ctxI = oddsContext(rest, snapshot.as_of, model.odds_te_alpha);
    const bi = logitFit(
      rest.map((p) => oddsFeatures(p, snapshot.as_of, ctxI)),
      yo.filter((_, j) => j !== i),
      model.odds_ridge,
    );
    looP.push(sigmoid(oddsFeatures(snapshot.protocols[i]!, snapshot.as_of, ctxI).reduce((s, x, j) => s + bi[j]! * x, 0)));
  }
  const oddsLooAuc = auc(looP, yo);
  const oddsLooBrier = brier(looP, yo);
  const otr = snapshot.protocols.map((p, i) => (p.listed_at !== null && p.listed_at < '2024-01-01' ? i : -1)).filter((i) => i >= 0);
  const ote = snapshot.protocols.map((p, i) => (p.listed_at === null || p.listed_at >= '2024-01-01' ? i : -1)).filter((i) => i >= 0);
  const ctxWf = oddsContext(otr.map((i) => snapshot.protocols[i]!), snapshot.as_of, model.odds_te_alpha);
  const bo = logitFit(
    otr.map((i) => oddsFeatures(snapshot.protocols[i]!, snapshot.as_of, ctxWf)),
    otr.map((i) => yo[i]!),
    model.odds_ridge,
  );
  const wfP = ote.map((i) => sigmoid(oddsFeatures(snapshot.protocols[i]!, snapshot.as_of, ctxWf).reduce((s, x, j) => s + bo[j]! * x, 0)));
  const wfY2 = ote.map((i) => yo[i]!);
  return {
    curve_n: tokened.length,
    curve_intercept: fitted.curve[0]!,
    curve_slope: fitted.curve[1]!,
    curve_loo_r2_log: curveLooR2,
    curve_loo_median_ape_pct: curveLooApe,
    curve_wf_train: trIdx.length,
    curve_wf_test: teIdx.length,
    curve_wf_r2_log: curveWfR2,
    curve_wf_median_ape_pct: curveWfApe,
    odds_n: snapshot.protocols.length,
    odds_pos: yo.reduce((s, v) => s + v, 0),
    odds_loo_auc: oddsLooAuc,
    odds_loo_brier: oddsLooBrier,
    odds_wf_train: otr.length,
    odds_wf_test: ote.length,
    odds_wf_auc: auc(wfP, wfY2),
    odds_wf_brier: brier(wfP, wfY2),
    bootstrap_reps: model.bootstrap_reps,
  };
}

// ---------------------------------------------------------------- farm plans

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** Net $/hour of farming one protocol, and whether it clears the hurdle.
    The farmer's expected share is the farmer pool (5% of launch value)
    divided among 10,000 assumed farmers: one farmer never takes the pool. */
export function farmEconomics(p: SnapshotProtocol, asOf: string, fitted: Fitted, model: ModelConstants): { netPerHour: number; verdict: 'farm' | 'skip'; expected: number; costs: number; hours: number } {
  const { odds } = impliedOf(p, asOf, fitted);
  const age = ageDays(asOf, p.listed_at);
  const hold = holdDaysFor(age);
  const weeks = hold / 7;
  const gasPerWeek = p.chains.includes('Ethereum') ? 6 : 2;
  const costs = Math.round((4 + gasPerWeek * weeks + 3) * 100) / 100;
  const hours = Math.round((0.5 + weeks * 0.25 + 0.25) * 100) / 100;
  const expected = (odds * curveValue(p, fitted.curve) * model.farmer_share) / model.farmers_sharing_pool;
  const net = (expected - costs) / hours;
  return { netPerHour: Math.round(net * 100) / 100, verdict: net >= model.hurdle_usd_per_hour ? 'farm' : 'skip', expected: Math.round(expected * 100) / 100, costs, hours };
}

function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** A protocol's farm plan: six steps, the last the net $/hour verdict. */
export function farmSteps(p: SnapshotProtocol, asOf: string, fitted: Fitted, model: ModelConstants): string[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const age = ageDays(asOf, p.listed_at);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const econ = farmEconomics(p, asOf, fitted, model);
  // Sensitivity: the same verdict under half and double the assumed farmers.
  const net5k = Math.round(((2 * econ.expected - econ.costs) / econ.hours) * 100) / 100;
  const net20k = Math.round(((econ.expected / 2 - econ.costs) / econ.hours) * 100) / 100;
  const verdict =
    econ.verdict === 'farm'
      ? `Verdict: farm — net $${econ.netPerHour.toFixed(2)}/hour after costs clears the $${model.hurdle_usd_per_hour}/hour hurdle (expected farmer share $${econ.expected.toFixed(2)}: ${model.farmer_share * 100}% of launch value split among ${model.farmers_sharing_pool} assumed farmers, costs $${econ.costs.toFixed(2)}, ${econ.hours} hours). Sensitivity: with 5,000 farmers net $${net5k.toFixed(2)}/hour; with 20,000 farmers net $${net20k.toFixed(2)}/hour.`
      : `Verdict: skip — net $${econ.netPerHour.toFixed(2)}/hour after costs is below the $${model.hurdle_usd_per_hour}/hour hurdle (expected farmer share $${econ.expected.toFixed(2)}: ${model.farmer_share * 100}% of launch value split among ${model.farmers_sharing_pool} assumed farmers, costs $${econ.costs.toFixed(2)}, ${econ.hours} hours). Sensitivity: with 5,000 farmers net $${net5k.toFixed(2)}/hour; with 20,000 farmers net $${net20k.toFixed(2)}/hour.`;
  const steps: FarmStep[] = [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: action, cost: `$${capital} of capital and about $4 of gas`, time: '15 minutes to set up' },
    { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: `about $${p.chains.includes('Ethereum') ? 6 : 2} of gas a week`, time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: `${verdict} Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
  return steps.map(stepText);
}

// ---------------------------------------------------------------- board

/**
 * Dashboard-only integrity notes, checked by hand against the snapshot and
 * DefiLlama live on 11 Dec 2026 (top 20 rows: every other row records no
 * token live either, and no other row is a tokened parent's own asset).
 * These notes are annotations only: they never enter the fit, the ranking
 * or the economics. The dTAO snapshot TVL ($376.0M) differs from its live
 * TVL (~$246.8M); the note states the null record, not a TVL.
 */
const INTEGRITY_NOTES: Record<string, string> = {
  usdd: 'Integrity flag: this row records no token — mcap_usd, gecko_id and symbol are all null in the snapshot and in DefiLlama live — but USDD is a dollar-pegged stablecoin of the TRON ecosystem, not a new token waiting to launch. Its implied value is a model estimate for the stablecoin itself. \'No token on record\' is not \'has no token\'.',
  'bittensor-dtao': 'Integrity flag: this row records no token — mcap_usd, gecko_id and symbol are all null in the snapshot and in DefiLlama live — but dTAO is a subnet asset of Bittensor, whose parent token TAO already trades (market cap $1,710,966,811.50 when checked on 11 Dec 2026, gecko_id bittensor). The parent\'s market cap is not this row\'s value: the implied value is a model estimate for the dTAO subnet. \'No token on record\' is not \'has no token\'.',
};

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

/** Bootstrap rank ranges: 5th/95th percentile rank per board row over seeded resamples. */
function bootstrapRanges(board: BoardRow[], snapshot: Snapshot, fitted: Fitted, model: ModelConstants): Map<string, { lo: number; hi: number }> {
  const rng = mulberry32(model.bootstrap_seed);
  const tokened = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const ranks = new Map<string, number[]>();
  for (const r of board) ranks.set(r.slug, []);
  for (let b = 0; b < model.bootstrap_reps; b++) {
    const sampleProto: SnapshotProtocol[] = [];
    for (let i = 0; i < snapshot.protocols.length; i++) sampleProto.push(snapshot.protocols[Math.floor(rng() * snapshot.protocols.length)]!);
    const sampleTok: SnapshotProtocol[] = [];
    for (let i = 0; i < tokened.length; i++) sampleTok.push(tokened[Math.floor(rng() * tokened.length)]!);
    const curve = huberFit(
      sampleTok.map((p) => [1, Math.log(p.tvl_usd)]),
      sampleTok.map((p) => Math.log(p.mcap_usd!)),
      model.huber_k,
    );
    const oddsCtx = oddsContext(sampleProto, snapshot.as_of, model.odds_te_alpha);
    const odds = logitFit(
      sampleProto.map((p) => oddsFeatures(p, snapshot.as_of, oddsCtx)),
      sampleProto.map((p) => (isPreToken(p) ? 0 : 1)),
      model.odds_ridge,
    );
    const fb: Fitted = { curve, odds, medianAge: oddsCtx.medianAge, oddsCtx };
    const scored = board.map((r) => {
      const p = snapshot.protocols.find((q) => q.slug === r.slug)!;
      return { slug: r.slug, implied: impliedOf(p, snapshot.as_of, fb).implied };
    });
    scored.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    scored.forEach((s, i) => ranks.get(s.slug)!.push(i + 1));
  }
  const out = new Map<string, { lo: number; hi: number }>();
  for (const [slug, rs] of ranks) {
    const sorted = [...rs].sort((a, b) => a - b);
    out.set(slug, { lo: sorted[Math.floor(0.05 * (sorted.length - 1))]!, hi: sorted[Math.ceil(0.95 * (sorted.length - 1))]! });
  }
  return out;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; validation: Validation } {
  const fitted = fitAll(snapshot, model);
  const validation = validate(snapshot, model, fitted);
  const chosen = snapshot.protocols.filter((p) => isRankable(p) || snapshot.watchlist.includes(p.slug));
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined && !chosen.includes(p)) chosen.push(p);
  }
  const scored = chosen.map((p) => {
    const { implied, curve, odds } = impliedOf(p, snapshot.as_of, fitted);
    return { p, implied, curve, odds };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const board: BoardRow[] = scored.map((s, i) => {
    const econ = farmEconomics(s.p, snapshot.as_of, fitted, model);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      age_days: ageDays(snapshot.as_of, s.p.listed_at),
      implied_value_usd: s.implied,
      // Full precision, not rounded: the dashboard recomputes implied from
      // these two numbers, and a rounded pair would not reproduce it.
      curve_value_usd: s.curve,
      token_odds_12m: s.odds,
      rank_lo: i + 1,
      rank_hi: i + 1,
      net_usd_per_hour: econ.netPerHour,
      farm_verdict: econ.verdict,
      farm_steps: farmSteps(s.p, snapshot.as_of, fitted, model),
      integrity_note: INTEGRITY_NOTES[s.p.slug] ?? null,
    };
  });
  const ranges = bootstrapRanges(board, snapshot, fitted, model);
  for (const r of board) {
    const range = ranges.get(r.slug)!;
    r.rank_lo = range.lo;
    r.rank_hi = range.hi;
  }
  return { board, validation };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const { board, validation } = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  // Accounting for all 758: every board row is pre-token, so the pre-token
  // protocols the board leaves out are exactly pre_token minus board.
  const boardSlugs = new Set(board.map((r) => r.slug));
  const preToken = snapshot.protocols.filter(isPreToken);
  const liveNonCex = snapshot.protocols.filter((p) => !isPreToken(p) && p.category !== 'CEX');
  const cex = snapshot.protocols.filter((p) => !isPreToken(p) && p.category === 'CEX');
  const accounting: Accounting = {
    total: snapshot.protocols.length,
    pre_token: preToken.length,
    board: board.length,
    pre_token_excluded: preToken.filter((p) => !boardSlugs.has(p.slug)).length,
    live_non_cex: liveNonCex.length,
    cex: cex.length,
    live_shown: live.length,
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    farmer_share: model.farmer_share,
    farmers_sharing_pool: model.farmers_sharing_pool,
    hurdle_usd_per_hour: model.hurdle_usd_per_hour,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    live_size: live.length,
    accounting,
    validation,
    rows: board.map((r) => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl_usd,
      change_7d: r.change_7d,
      age_days: r.age_days,
      implied_value_usd: r.implied_value_usd,
      curve_value_usd: r.curve_value_usd,
      token_odds_12m: r.token_odds_12m,
      rank_lo: r.rank_lo,
      rank_hi: r.rank_hi,
      net_usd_per_hour: r.net_usd_per_hour,
      farm_verdict: r.farm_verdict,
      farm_steps: r.farm_steps,
      integrity_note: r.integrity_note,
    })),
    live,
  };
  return { board, radar };
}

/**
 * The full 758-row ledger as CSV: every snapshot protocol with its status,
 * so the accounting on the dashboard can be reconciled row by row from the
 * snapshot. Board rows come first in rank order, then the rest by slug.
 * The partition matches RadarData.accounting exactly.
 */
export function buildLedger(snapshot: Snapshot, board: BoardRow[]): string {
  const rankOf = new Map(board.map((r) => [r.slug, r.rank]));
  const statusOf = (p: SnapshotProtocol): string => {
    if (rankOf.has(p.slug)) return 'board';
    if (isPreToken(p)) return 'pre-token-excluded';
    if (p.category === 'CEX') return 'CEX';
    return 'live-non-CEX';
  };
  const cell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = snapshot.protocols.map((p) => ({
    slug: p.slug,
    rank: rankOf.get(p.slug) ?? null,
    line: [
      cell(p.slug),
      cell(p.name),
      statusOf(p),
      rankOf.has(p.slug) ? String(rankOf.get(p.slug)) : '',
      cell(p.category ?? ''),
      cell(p.chains.join(';')),
      String(p.tvl_usd),
      p.mcap_usd === null ? '' : String(p.mcap_usd),
    ].join(','),
  }));
  rows.sort((a, b) => {
    if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
    if (a.rank !== null) return -1;
    if (b.rank !== null) return 1;
    return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
  });
  return `slug,name,status,rank,category,chains,tvl_usd,mcap_usd\n${rows.map((r) => r.line).join('\n')}\n`;
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board holds ${board.length} rows, the gate takes 100 to 4000`;
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
