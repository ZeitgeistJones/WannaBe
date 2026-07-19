export type Feature = "froggy-eyes" | "dog-eyes" | "cat-ears" | "sad-eyes" | "hat" | "none";

export type VisualSignature = {
  hue: number; // 0-360
  sat: number; // 0-100
  light: number; // 0-100
  feature: Feature;
};

// Hand-picked so the household names actually look like themselves.
// Anything not listed here falls through to the deterministic hash below,
// so a brand-new trending coin still gets a stable, repeatable identity
// instead of a random one every refresh.
const KNOWN: Record<string, VisualSignature> = {
  "pepe": { hue: 100, sat: 45, light: 46, feature: "froggy-eyes" },
  "dogecoin": { hue: 42, sat: 60, light: 55, feature: "dog-eyes" },
  "shiba-inu": { hue: 18, sat: 70, light: 52, feature: "dog-eyes" },
  "bonk": { hue: 27, sat: 85, light: 55, feature: "dog-eyes" },
  "floki": { hue: 14, sat: 75, light: 50, feature: "dog-eyes" },
  "dogwifhat": { hue: 36, sat: 45, light: 60, feature: "hat" },
  "mog-coin": { hue: 280, sat: 40, light: 55, feature: "cat-ears" },
  "cat-in-a-dogs-world": { hue: 262, sat: 45, light: 55, feature: "cat-ears" },
  "popcat": { hue: 50, sat: 80, light: 55, feature: "cat-ears" },
  "book-of-meme": { hue: 320, sat: 60, light: 55, feature: "none" },
  "turbo": { hue: 132, sat: 55, light: 48, feature: "froggy-eyes" },
  "based-brett": { hue: 205, sat: 55, light: 55, feature: "froggy-eyes" },
  "fartcoin": { hue: 285, sat: 50, light: 60, feature: "none" },
  "wojak": { hue: 30, sat: 5, light: 68, feature: "sad-eyes" },
};

// Simple deterministic string hash -> stable hue/sat/light for anything
// not in the KNOWN map. Same coin id always produces the same signature.
function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function getVisualSignature(id: string, symbol: string): VisualSignature {
  const key = id.toLowerCase();
  if (KNOWN[key]) return KNOWN[key];

  const h = hashString(key || symbol);
  return {
    hue: h % 360,
    sat: 50 + (h % 20),
    light: 48 + ((h >> 4) % 12),
    feature: "none",
  };
}

export function toHsl(sig: VisualSignature, alpha = 1): string {
  return alpha >= 1
    ? `hsl(${sig.hue} ${sig.sat}% ${sig.light}%)`
    : `hsl(${sig.hue} ${sig.sat}% ${sig.light}% / ${alpha})`;
}
