"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { BlendedCoin } from "@/lib/blend";

// canvas needs the real window/DPR, so keep it out of the server bundle
const CreatureCanvas = dynamic(() => import("./creature"), { ssr: false });

const POLL_MS = 20_000;

export default function Home() {
  const [coins, setCoins] = useState<BlendedCoin[]>([]);
  const [energy, setEnergy] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [secondsAgo, setSecondsAgo] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const res = await fetch("/api/memepower");
        const json = await res.json();
        if (cancelled) return;
        if (Array.isArray(json.coins)) {
          setCoins(json.coins);
          setEnergy(typeof json.energy === "number" ? json.energy : 0);
          setUpdatedAt(json.updatedAt);
          setError(false);
        }
      } catch {
        if (!cancelled) setError(true);
      }
    }

    poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (updatedAt) setSecondsAgo(Math.floor((Date.now() - updatedAt) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [updatedAt]);

  const top = coins.slice(0, 6);
  const flaring = coins.find((c) => c.flare);

  return (
    <main>
      {coins.length > 0 && <CreatureCanvas coins={coins} energy={energy} />}
      {coins.length === 0 && !error && (
        <p className="loading-msg">FORMING...</p>
      )}
      {error && coins.length === 0 && (
        <p className="loading-msg">MEME DATA UNAVAILABLE - RETRYING</p>
      )}

      <div className="hud">
        <div>
          <p className="title">
            WANNA<span className="accent">BE</span>
          </p>
          <p className="subtitle">
            a grifter built from nothing but wanting to belong. it becomes
            whatever's cool, live, from real market data.
          </p>
        </div>

        <div className="footer-row">
          <div className="legend">
            {top.map((c) => (
              <div className="legend-row" key={c.id}>
                <span
                  className="legend-swatch"
                  style={{ background: `hsl(${c.hue} ${c.sat}% ${c.light}%)` }}
                />
                <span className="legend-pct">{Math.round(c.weight * 100)}%</span>
                <span className="legend-name">{c.symbol}</span>
                {c.flare && <span className="legend-flare">PUMPING</span>}
              </div>
            ))}
          </div>
          <div className="status">
            {flaring && <div>🔥 {flaring.symbol} surging</div>}
            <div>energy {Math.round(energy * 100)}%</div>
            <div>
              {updatedAt ? `updated ${secondsAgo}s ago` : "connecting..."}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
