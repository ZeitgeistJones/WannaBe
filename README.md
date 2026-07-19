# Wannabe 🫧

*"A grifter built from nothing but wanting to belong."*

One living creature, made of whatever memecoins are actually pumping right now. Shape, size, and color blend continuously from real Base/crypto market data — no wallet connect, no writes, just a screen you leave open.

## What it looks like

ONE creature — a single closed body whose silhouette is recomputed every frame as the literal weighted sum of every meme's shape signature. When Pepe's market weight rises, the body's geometry drifts froggy (eye-bulges on top, mouth widens); Doge's ear-points shrink but stay visible as traces. It's real shape morphing on shared control points, not a crossfade or recolor.

Two independent axes drive it:
- **FORM** (who is winning) — blend weights push the 32 control points, face parameters (eye spacing, mouth curve/open), and color gradient
- **ENERGY** (how violent the market is) — weighted |24h move| drives jitter amplitude, motion speed, breathing rate, and twitch frequency, independent of who's winning

Idle behavior keeps it alive between updates: breathing, blinking on a randomized timer, per-point micro-wobble, and occasional twitches. Pumps past +25% fire an expanding pulse ring in that meme's color.

## The morph rig (lib/morph.ts)

Every meme is authored against the SAME 32-point radial topology as a plain array of offsets built from `bump(angle, width, height)` calls — "make pepe's mouth wider" is a one-line edit. Unknown/new trending coins get a deterministic procedural signature from their id hash, so they're stable across refreshes. To eyeball shape edits without deploying: `npx --yes tsx scripts/render-test.ts` writes test SVGs of pure and blended forms.

## The formula (this is the part that keeps it interesting)

Every ~90 seconds, the server pulls the top ~14 meme-token coins by volume from CoinGecko and runs them through:

1. **Raw score per coin** — 70% normalized 24h price momentum, 30% normalized log(volume). Momentum decides who's "winning"; volume is a tiebreaker so a thin illiquid +80% mover doesn't totally eclipse a coin with real trading behind it.
2. **Softmax with temperature (0.6)** — converts raw scores into blend weights that sum to 1. Temperature controls how decisive the blend is: too low and one coin snaps to 100%, too high and everything blurs into gray mush. 0.6 keeps 1-2 coins visually dominant without ever fully erasing the rest.
3. **EMA smoothing (α=0.35) against the previous state** — the creature doesn't snap to the new blend, it eases into it over several refreshes. This is what makes it feel alive rather than a slideshow.
4. **A weight floor (1.5%)** — every coin currently in the basket keeps at least a sliver of visual presence, so it's never a single flat color even when one meme is dominating headlines.
5. **Flare detection** — independent of the slow-moving blend weight, any coin whose 24h change crosses +25% gets a discrete "flare": a pulsing glow and a callout, so a sudden pump reads as a dramatic moment immediately, not three refreshes later.
6. **Continuous idle motion on the client** — sine-based orbital drift and wobble run every frame regardless of whether new data has arrived, so the creature never looks static between the ~90s data refreshes.

All of this lives in `lib/blend.ts` with the constants clearly labeled if you want to retune the personality (make it snappier, calmer, more dramatic on pumps, etc).

## Stack

Next.js 14 (App Router) · Vercel · Upstash Redis (stores the EMA state + a short-lived cache of the last computed blend) · CoinGecko public API (free, keyless) · HTML canvas for rendering. No wallet, no contracts, no writes anywhere.

## Deploy (no CLI needed)

1. **GitHub Desktop:** new repo, drop this folder in, commit, push.
2. **Vercel:** Add New Project → import the repo. Auto-detects Next.js.
3. **Environment variables** (Project Settings → Environment Variables):

| Variable | Required |
|---|---|
| `UPSTASH_REDIS_REST_URL` | yes |
| `UPSTASH_REDIS_REST_TOKEN` | yes |

(Same Upstash database you're already using for other projects works fine — different key namespace, `memepower:*`.)

4. Deploy. First load will say "FORMING..." for a second while the first CoinGecko fetch completes, then the creature appears.

## Rate limits & costs

- CoinGecko's free public API is keyless but shared globally, so the route only actually calls out to it once every 90 seconds max (cached in Redis in between) — regardless of how many people have the page open. One busy day of traffic still only makes ~960 CoinGecko calls, comfortably inside the free tier.
- No AI API calls anywhere in this one — it's pure data + math + canvas, so there's effectively no per-user cost beyond normal Vercel/Redis usage.

## Tuning knobs (all in `lib/blend.ts`)

- `TEMPERATURE` — lower = more decisive/winner-take-more blend
- `EMA_ALPHA` — lower = slower, more fluid transitions
- `FLOOR` — minimum visual presence per live coin
- `FLARE_THRESHOLD` — 24h % change that triggers a pump pulse

## Ideas for v2 (don't build until this one's been watched for a week)

- Click a coin in the legend to "pin" the camera/zoom toward it
- A timelapse scrub bar showing how the creature looked an hour/day ago
- Sound: a low ambient hum that pitches up during a flare
- Basename or CLAWD-holder detection to unlock a special CLAWD-tinted variant

## Honest note

This is an ambient art piece / attention object, not a trading signal — it visualizes momentum + volume, not a prediction. Nothing here should be read as financial advice, and the blend weight is a mood, not a forecast.
