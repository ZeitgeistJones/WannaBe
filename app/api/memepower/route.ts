import { NextResponse } from "next/server";
import { redis } from "@/lib/redis";
import { fetchMemeBasket } from "@/lib/coingecko";
import { computeBlend, BlendState, BlendedCoin } from "@/lib/blend";

export const dynamic = "force-dynamic";

const STATE_KEY = "memepower:state";
const RESULT_KEY = "memepower:result";
const MIN_REFRESH_MS = 90_000; // don't hammer CoinGecko's free tier

type CachedResult = {
  coins: BlendedCoin[];
  energy: number;
  updatedAt: number;
};

export async function GET() {
  try {
    const [rawState, rawResult] = await Promise.all([
      redis.get(STATE_KEY),
      redis.get(RESULT_KEY),
    ]);

    const prevState: BlendState | null =
      typeof rawState === "string" ? JSON.parse(rawState) : (rawState as any) || null;
    const prevResult: CachedResult | null =
      typeof rawResult === "string" ? JSON.parse(rawResult) : (rawResult as any) || null;

    const isStale =
      !prevResult || Date.now() - prevResult.updatedAt > MIN_REFRESH_MS;

    if (!isStale && prevResult) {
      return NextResponse.json(prevResult);
    }

    const basket = await fetchMemeBasket();
    const { coins, energy, nextState } = computeBlend(basket, prevState);

    const result: CachedResult = { coins, energy, updatedAt: Date.now() };

    await Promise.all([
      redis.set(STATE_KEY, JSON.stringify(nextState)),
      redis.set(RESULT_KEY, JSON.stringify(result)),
    ]);

    return NextResponse.json(result);
  } catch (e: any) {
    console.error("memepower error:", e);
    // if CoinGecko hiccups, serve the last good cached result rather
    // than breaking the page
    const rawResult = await redis.get(RESULT_KEY).catch(() => null);
    const prevResult =
      typeof rawResult === "string" ? JSON.parse(rawResult) : rawResult;
    if (prevResult) return NextResponse.json(prevResult);
    return NextResponse.json(
      { error: "meme data unavailable", coins: [], updatedAt: Date.now() },
      { status: 502 }
    );
  }
}
