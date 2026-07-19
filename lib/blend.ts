import { CoinSnapshot } from "./coingecko";
import { getVisualSignature } from "./identity";

export type BlendedCoin = {
  id: string;
  symbol: string;
  name: string;
  weight: number; // 0-1, sums to 1 across all returned coins
  pct24h: number;
  flare: boolean; // true = currently pumping hard, trigger a visual pulse
  hue: number;
  sat: number;
  light: number;
  feature: string;
};

export type BlendState = {
  weights: Record<string, number>; // persisted EMA weight per coin id
  updatedAt: number;
};

// ---- tunable constants ----
// Temperature for the softmax. Lower = more decisive / winner-take-more.
// Higher = flatter blend, everything contributes more evenly.
// 0.5-0.7 keeps one or two coins visually dominant without ever fully
// blotting out the rest.
const TEMPERATURE = 0.6;

// EMA smoothing factor. Lower = slower, more fluid transitions between
// refreshes (the creature drifts into its new shape rather than snapping).
const EMA_ALPHA = 0.35;

// Every coin currently in the basket keeps at least this much weight,
// so the blend is never a single flat color - there's always a
// multi-meme amalgamation, even when one coin is dominating the news.
const FLOOR = 0.015;

// A coin below this weight and no longer in the live basket gets pruned
// from the persisted state entirely (otherwise long-dead coins would
// linger forever at a tiny weight).
const PRUNE_BELOW = 0.004;

// 24h % change above this triggers a "flare" - a discrete pump event,
// independent of the smoothed blend weight, so a sudden spike reads as
// a dramatic visual moment even before the slow EMA catches up.
const FLARE_THRESHOLD = 25;

function softmax(scores: number[], temperature: number): number[] {
  const scaled = scores.map((s) => s / temperature);
  const max = Math.max(...scaled);
  const exps = scaled.map((s) => Math.exp(s - max));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

function normalize(values: number[]): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  return values.map((v) => (v - min) / range);
}

export type BlendResult = {
  coins: BlendedCoin[];
  // 0..1 - how violent the market is right now, independent of who's
  // winning. weighted mean of |24h change| across the basket, clamped.
  // drives the creature's energy (jitter, speed, pulse), while the
  // weights drive its form. the two axes are deliberately separate.
  energy: number;
  nextState: BlendState;
};

export function computeBlend(
  basket: CoinSnapshot[],
  prevState: BlendState | null
): BlendResult {
  const prevWeights = prevState?.weights || {};

  if (basket.length === 0) {
    return {
      coins: [],
      energy: 0,
      nextState: { weights: prevWeights, updatedAt: Date.now() },
    };
  }

  // raw score per coin: 70% momentum (24h % change, clamped), 30% liquidity
  // (log-scaled volume). Momentum drives *which* meme is winning; liquidity
  // is a tiebreaker so a thin, illiquid +90% mover doesn't totally eclipse
  // a coin with real volume behind it.
  const momentum = basket.map((c) => Math.max(-40, Math.min(120, c.pct24h)));
  const liquidity = basket.map((c) => Math.log10(c.volume + 1));

  const momentumNorm = normalize(momentum);
  const liquidityNorm = normalize(liquidity);

  const rawScores = basket.map((_, i) => 0.7 * momentumNorm[i] + 0.3 * liquidityNorm[i]);
  const targetWeights = softmax(rawScores, TEMPERATURE);

  // merge with persisted EMA state across the union of "currently in
  // basket" and "was in previous state" ids, so a coin that just fell out
  // of the top-14 fades out over a few refreshes instead of vanishing.
  const ids = new Set([...basket.map((c) => c.id), ...Object.keys(prevWeights)]);
  const merged: Record<string, number> = {};

  basket.forEach((c, i) => {
    const target = targetWeights[i];
    const prev = prevWeights[c.id] ?? 0;
    merged[c.id] = EMA_ALPHA * target + (1 - EMA_ALPHA) * prev;
  });

  ids.forEach((id) => {
    if (merged[id] === undefined) {
      // coin dropped out of the live basket entirely - decay it toward 0
      const prev = prevWeights[id] ?? 0;
      merged[id] = (1 - EMA_ALPHA) * prev;
    }
  });

  // floor for anything currently live, then prune anything that decayed
  // below the cutoff
  basket.forEach((c) => {
    merged[c.id] = Math.max(merged[c.id], FLOOR);
  });
  Object.keys(merged).forEach((id) => {
    if (merged[id] < PRUNE_BELOW) delete merged[id];
  });

  // renormalize to sum to 1
  const total = Object.values(merged).reduce((a, b) => a + b, 0) || 1;
  Object.keys(merged).forEach((id) => {
    merged[id] = merged[id] / total;
  });

  const coins: BlendedCoin[] = basket
    .filter((c) => merged[c.id] !== undefined)
    .map((c) => {
      const sig = getVisualSignature(c.id, c.symbol);
      return {
        id: c.id,
        symbol: c.symbol,
        name: c.name,
        weight: merged[c.id],
        pct24h: c.pct24h,
        flare: c.pct24h >= FLARE_THRESHOLD,
        hue: sig.hue,
        sat: sig.sat,
        light: sig.light,
        feature: sig.feature,
      };
    })
    .sort((a, b) => b.weight - a.weight);

  // energy: weight the |24h move| of each coin by its blend weight, so
  // the dominant meme's violence matters most, then normalize so ~30%
  // weighted-average move = full energy
  const energyRaw = coins.reduce(
    (sum, c) => sum + c.weight * Math.min(Math.abs(c.pct24h), 60),
    0
  );
  const energy = Math.max(0, Math.min(1, energyRaw / 30));

  return {
    coins,
    energy,
    nextState: { weights: merged, updatedAt: Date.now() },
  };
}
