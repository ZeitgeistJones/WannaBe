// Free, keyless CoinGecko public API. Rate limits are generous but shared
// globally with everyone hitting api.coingecko.com without a key, so the
// route caller is responsible for not calling this more than ~ every 90s
// (see app/api/memepower/route.ts).

export type CoinSnapshot = {
  id: string;
  symbol: string;
  name: string;
  pct24h: number; // price_change_percentage_24h, can be negative
  volume: number; // total_volume in USD
  marketCap: number;
};

const ENDPOINT =
  "https://api.coingecko.com/api/v3/coins/markets" +
  "?vs_currency=usd&category=meme-token&order=volume_desc" +
  "&per_page=14&page=1&price_change_percentage=24h&sparkline=false";

export async function fetchMemeBasket(): Promise<CoinSnapshot[]> {
  const res = await fetch(ENDPOINT, {
    headers: { Accept: "application/json" },
    // this is a live-market snapshot, never serve a stale Next.js cache
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`coingecko ${res.status}`);
  }
  const json = await res.json();
  if (!Array.isArray(json)) throw new Error("coingecko: unexpected shape");

  return json
    .map((c: any) => ({
      id: String(c.id),
      symbol: String(c.symbol || "").toUpperCase(),
      name: String(c.name || c.id),
      pct24h: typeof c.price_change_percentage_24h === "number" ? c.price_change_percentage_24h : 0,
      volume: typeof c.total_volume === "number" ? c.total_volume : 0,
      marketCap: typeof c.market_cap === "number" ? c.market_cap : 0,
    }))
    .filter((c) => c.volume > 0);
}
