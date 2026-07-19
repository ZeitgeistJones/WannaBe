"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { BlendedCoin } from "@/lib/blend";
import { KNOWN_MEME_IDS, getSignature } from "@/lib/morph";

const CreatureCanvas = dynamic(() => import("../creature"), { ssr: false });

// friendlier labels than raw coingecko ids
const LABELS: Record<string, string> = {
  pepe: "PEPE",
  dogecoin: "DOGE",
  "shiba-inu": "SHIB",
  bonk: "BONK",
  floki: "FLOKI",
  dogwifhat: "WIF",
  "mog-coin": "MOG",
  popcat: "POPCAT",
  wojak: "WOJAK",
  "based-brett": "BRETT",
  turbo: "TURBO",
  fartcoin: "FART",
};

export default function TestPage() {
  const [weights, setWeights] = useState<Record<string, number>>({
    pepe: 60,
    dogecoin: 25,
    wojak: 15,
  });
  const [energy, setEnergy] = useState(20);
  const [flareId, setFlareId] = useState<string | null>(null);
  const [customId, setCustomId] = useState("");
  const [customWeight, setCustomWeight] = useState(0);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "auto";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const activeIds = KNOWN_MEME_IDS.filter((id) => (weights[id] || 0) > 0);
  const hasCustom = customId.trim().length > 0 && customWeight > 0;

  const coins: BlendedCoin[] = useMemo(() => {
    const entries: { id: string; w: number }[] = KNOWN_MEME_IDS.map((id) => ({
      id,
      w: weights[id] || 0,
    }));
    if (hasCustom) entries.push({ id: customId.trim().toLowerCase(), w: customWeight });

    const total = entries.reduce((s, e) => s + e.w, 0) || 1;

    return entries
      .filter((e) => e.w > 0)
      .map((e) => {
        const sig = getSignature(e.id);
        return {
          id: e.id,
          symbol: LABELS[e.id] || e.id.toUpperCase().slice(0, 8),
          name: e.id,
          weight: e.w / total,
          pct24h: 0,
          flare: e.id === flareId,
          hue: sig.hue,
          sat: sig.sat,
          light: sig.light,
        };
      })
      .sort((a, b) => b.weight - a.weight);
  }, [weights, energy, flareId, customId, customWeight, hasCustom]);

  function setW(id: string, v: number) {
    setWeights((prev) => ({ ...prev, [id]: v }));
  }

  function pump(id: string) {
    setFlareId(id);
    setTimeout(() => setFlareId((cur) => (cur === id ? null : cur)), 200);
  }

  function evenSplit() {
    const n = KNOWN_MEME_IDS.length;
    const v = Math.round(100 / n);
    const next: Record<string, number> = {};
    KNOWN_MEME_IDS.forEach((id) => (next[id] = v));
    setWeights(next);
  }

  function reset() {
    setWeights({});
  }

  function isolate(id: string) {
    const next: Record<string, number> = {};
    KNOWN_MEME_IDS.forEach((k) => (next[k] = k === id ? 100 : 0));
    setWeights(next);
  }

  return (
    <main style={{ overflow: "visible", height: "auto", minHeight: "100vh" }}>
      <div style={{ position: "fixed", inset: 0, zIndex: 0 }}>
        {coins.length > 0 && <CreatureCanvas coins={coins} energy={energy / 100} />}
        {coins.length === 0 && <p className="loading-msg">move a slider</p>}
      </div>

      <div className="hud" style={{ position: "fixed", pointerEvents: "none", zIndex: 1 }}>
        <div>
          <p className="title">
            WANNA<span className="accent">BE</span> — TEST MODE
          </p>
          <p className="subtitle">
            manual weights, no live data. tune shapes before deploying.
          </p>
        </div>
      </div>

      <div style={{ height: "100vh" }} />

      <div className="test-panel">
        <div className="test-row test-actions">
          <button onClick={evenSplit}>even split all</button>
          <button onClick={reset}>reset</button>
        </div>

        <div className="test-row">
          <label>energy (volatility)</label>
          <input
            type="range"
            min={0}
            max={100}
            value={energy}
            onChange={(e) => setEnergy(Number(e.target.value))}
          />
          <span>{energy}%</span>
        </div>

        <div className="test-rule" />

        {KNOWN_MEME_IDS.map((id) => (
          <div className="test-row" key={id}>
            <label>{LABELS[id] || id}</label>
            <input
              type="range"
              min={0}
              max={100}
              value={weights[id] || 0}
              onChange={(e) => setW(id, Number(e.target.value))}
            />
            <span>{Math.round(coins.find((c) => c.id === id)?.weight * 100 || 0)}%</span>
            <button onClick={() => isolate(id)} title="set this to 100%, everything else to 0">
              solo
            </button>
            <button onClick={() => pump(id)} title="fire a flare pulse">
              🔥
            </button>
          </div>
        ))}

        <div className="test-rule" />

        <div className="test-row">
          <label>custom id</label>
          <input
            type="text"
            className="test-text"
            placeholder="any string (tests procedural fallback)"
            value={customId}
            onChange={(e) => setCustomId(e.target.value)}
          />
          <input
            type="range"
            min={0}
            max={100}
            value={customWeight}
            onChange={(e) => setCustomWeight(Number(e.target.value))}
          />
          <span>{customWeight}%</span>
        </div>

        <p className="test-note">
          active: {activeIds.length + (hasCustom ? 1 : 0)} · weights normalize
          to 100% automatically, same as production
        </p>
      </div>
    </main>
  );
}
