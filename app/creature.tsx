"use client";

import { useEffect, useRef } from "react";
import { BlendedCoin } from "@/lib/blend";
import { N_POINTS, getSignature, neutralFace, FaceParams } from "@/lib/morph";

// ---------------------------------------------------------------
// One body. 32 control points. Every meme in the basket pushes on
// those same points in proportion to its live market weight; the
// silhouette you see is the literal weighted sum - a continuously
// renegotiated amalgamation, not a crossfade between mascots.
//
// Two independent axes:
//   FORM   <- blend weights (who is winning)  -> target offsets/face/color
//   ENERGY <- market volatility (how violent) -> jitter, speed, pulse
// Plus idle behavior (breathing, blinking, micro-twitch) so it is
// never frozen even when the market is asleep.
// ---------------------------------------------------------------

type CreatureState = {
  // eased geometry
  offsets: number[]; // current radial offset per point
  targetOffsets: number[];
  face: FaceParams;
  targetFace: FaceParams;
  energy: number;
  targetEnergy: number;
  // color stops (top 3 by weight), eased
  colors: { hue: number; sat: number; light: number; w: number }[];
  targetColors: { hue: number; sat: number; light: number; w: number }[];
  // idle machinery
  phases: number[]; // per-point noise phase
  blinkAt: number; // timestamp of next blink
  blinkAmount: number; // 0 open .. 1 closed
  twitch: number[]; // per-point impulse, decays
  pulses: { start: number; hue: number }[]; // flare rings
  flaredIds: Set<string>;
};

let S: CreatureState | null = null;

function initState(): CreatureState {
  return {
    offsets: new Array(N_POINTS).fill(0),
    targetOffsets: new Array(N_POINTS).fill(0),
    face: neutralFace(),
    targetFace: neutralFace(),
    energy: 0,
    targetEnergy: 0,
    colors: [],
    targetColors: [],
    phases: Array.from({ length: N_POINTS }, () => Math.random() * 1000),
    blinkAt: performance.now() + 2000,
    blinkAmount: 0,
    twitch: new Array(N_POINTS).fill(0),
    pulses: [],
    flaredIds: new Set(),
  };
}

const FACE_KEYS: (keyof FaceParams)[] = [
  "eyeSpacing",
  "eyeSize",
  "eyeHeight",
  "pupilDrop",
  "pupilSize",
  "lidDroop",
  "mouthCurve",
  "mouthWidth",
  "mouthOpen",
  "mouthThickness",
];

// circular-safe hue easing (so 350 -> 10 goes the short way)
function easeHue(current: number, target: number, alpha: number): number {
  let d = target - current;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return (current + d * alpha + 360) % 360;
}

export default function CreatureCanvas({
  coins,
  energy,
}: {
  coins: BlendedCoin[];
  energy: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>();

  // reconcile new market data into targets. actual motion toward the
  // targets happens continuously in the frame loop.
  useEffect(() => {
    if (!S) S = initState();
    if (coins.length === 0) return;

    // FORM: weighted sum of signatures on the shared topology
    const target = new Array(N_POINTS).fill(0);
    const face: any = {};
    FACE_KEYS.forEach((k) => (face[k] = 0));

    coins.forEach((c) => {
      const sig = getSignature(c.id);
      for (let i = 0; i < N_POINTS; i++) {
        target[i] += c.weight * sig.offsets[i];
      }
      FACE_KEYS.forEach((k) => {
        face[k] += c.weight * sig.face[k];
      });
    });

    S.targetOffsets = target;
    S.targetFace = face as FaceParams;
    S.targetEnergy = energy;

    // COLOR: top 3 by weight become gradient stops
    S.targetColors = coins.slice(0, 3).map((c) => {
      const sig = getSignature(c.id);
      return { hue: sig.hue, sat: sig.sat, light: sig.light, w: c.weight };
    });

    // FLARE pulses: fire once per coin per flare episode
    coins.forEach((c) => {
      if (c.flare && !S!.flaredIds.has(c.id)) {
        S!.flaredIds.add(c.id);
        const sig = getSignature(c.id);
        S!.pulses.push({ start: performance.now(), hue: sig.hue });
      }
      if (!c.flare) S!.flaredIds.delete(c.id);
    });
  }, [coins, energy]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (!S) S = initState();

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = window.innerWidth * dpr;
      canvas!.height = window.innerHeight * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    function frame(t: number) {
      const st = S!;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.27;

      // ---- ease everything toward targets (the "renegotiation") ----
      const formAlpha = 0.025; // slow drift between forms
      for (let i = 0; i < N_POINTS; i++) {
        st.offsets[i] += (st.targetOffsets[i] - st.offsets[i]) * formAlpha;
      }
      FACE_KEYS.forEach((k) => {
        st.face[k] += (st.targetFace[k] - st.face[k]) * formAlpha;
      });
      st.energy += (st.targetEnergy - st.energy) * 0.05;

      // colors ease with hue wrapping
      while (st.colors.length < st.targetColors.length)
        st.colors.push({ ...st.targetColors[st.colors.length] });
      st.colors.length = Math.max(st.colors.length, 1);
      st.targetColors.forEach((tc, i) => {
        const c = st.colors[i] || (st.colors[i] = { ...tc });
        c.hue = easeHue(c.hue, tc.hue, 0.03);
        c.sat += (tc.sat - c.sat) * 0.03;
        c.light += (tc.light - c.light) * 0.03;
        c.w += (tc.w - c.w) * 0.03;
      });

      // ---- idle + energy machinery ----
      const speed = reducedMotion ? 0.2 : 1 + st.energy * 2.5;
      const breathe = reducedMotion
        ? 0
        : Math.sin(t * 0.0011 * speed) * 0.015 * (1 + st.energy);

      // blink scheduling
      if (t > st.blinkAt) {
        st.blinkAmount = 1;
        st.blinkAt = t + 2400 + Math.random() * 3600;
      }
      st.blinkAmount *= 0.82; // reopen quickly

      // random micro-twitch, more frequent when energetic
      if (!reducedMotion && Math.random() < 0.004 + st.energy * 0.02) {
        const idx = Math.floor(Math.random() * N_POINTS);
        st.twitch[idx] += 0.06 + st.energy * 0.12;
      }
      for (let i = 0; i < N_POINTS; i++) st.twitch[i] *= 0.9;

      // ---- compute this frame's silhouette points ----
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < N_POINTS; i++) {
        const a = (i / N_POINTS) * Math.PI * 2 - Math.PI / 2; // idx 0 = top
        const idleWobble = reducedMotion
          ? 0
          : Math.sin(t * 0.0007 * speed + st.phases[i]) * 0.02;
        const jitter = reducedMotion
          ? 0
          : (Math.sin(t * 0.013 + st.phases[i] * 3) *
              0.5 +
              Math.sin(t * 0.031 + st.phases[i] * 7) * 0.5) *
            0.03 *
            st.energy;
        let r =
          R *
          (1 +
            st.offsets[i] +
            breathe +
            idleWobble +
            jitter +
            st.twitch[i]);
        r = Math.max(R * 0.3, r); // self-intersection guard
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }

      // ---- draw ----
      ctx!.clearRect(0, 0, w, h);

      // flare pulse rings (behind the body)
      st.pulses = st.pulses.filter((p) => t - p.start < 1600);
      st.pulses.forEach((p) => {
        const age = (t - p.start) / 1600;
        ctx!.strokeStyle = `hsl(${p.hue} 80% 60% / ${(1 - age) * 0.55})`;
        ctx!.lineWidth = 3 * (1 - age) + 1;
        ctx!.beginPath();
        ctx!.arc(cx, cy, R * (1.1 + age * 1.4), 0, Math.PI * 2);
        ctx!.stroke();
      });

      // soft ambient glow behind body, tinted by dominant color
      const dom = st.colors[0];
      if (dom) {
        const glow = ctx!.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 2.1);
        glow.addColorStop(0, `hsl(${dom.hue} ${dom.sat}% ${dom.light}% / ${0.16 + st.energy * 0.1})`);
        glow.addColorStop(1, "hsl(0 0% 0% / 0)");
        ctx!.fillStyle = glow;
        ctx!.fillRect(0, 0, w, h);
      }

      // body: closed Catmull-Rom spline through the control points
      ctx!.beginPath();
      for (let i = 0; i < N_POINTS; i++) {
        const p0 = pts[(i - 1 + N_POINTS) % N_POINTS];
        const p1 = pts[i];
        const p2 = pts[(i + 1) % N_POINTS];
        const p3 = pts[(i + 2) % N_POINTS];
        const c1x = p1.x + (p2.x - p0.x) / 6;
        const c1y = p1.y + (p2.y - p0.y) / 6;
        const c2x = p2.x - (p3.x - p1.x) / 6;
        const c2y = p2.y - (p3.y - p1.y) / 6;
        if (i === 0) ctx!.moveTo(p1.x, p1.y);
        ctx!.bezierCurveTo(c1x, c1y, c2x, c2y, p2.x, p2.y);
      }
      ctx!.closePath();

      // fill: radial gradient blending the top colors by eased weight
      if (st.colors.length) {
        const grad = ctx!.createRadialGradient(
          cx,
          cy - R * 0.15,
          R * 0.1,
          cx,
          cy,
          R * 1.35
        );
        const totalW = st.colors.reduce((s, c) => s + c.w, 0) || 1;
        let acc = 0;
        st.colors.forEach((c) => {
          const stop = Math.min(0.98, Math.max(0.02, acc / totalW));
          grad.addColorStop(stop, `hsl(${c.hue} ${c.sat}% ${c.light}%)`);
          acc += c.w;
        });
        const last = st.colors[st.colors.length - 1];
        grad.addColorStop(1, `hsl(${last.hue} ${last.sat}% ${Math.max(20, last.light - 18)}%)`);
        ctx!.fillStyle = grad;
      } else {
        ctx!.fillStyle = "hsl(220 20% 40%)";
      }
      ctx!.fill();

      // subtle rim
      ctx!.strokeStyle = "rgba(255,255,255,0.14)";
      ctx!.lineWidth = 1.5;
      ctx!.stroke();

      // ---- face (blended params, drawn from the same weights) ----
      const f = st.face;
      const eyeY = cy + f.eyeHeight * R * 0.6;
      const eyeDX = f.eyeSpacing * R * 0.55;
      const eyeR = Math.max(3, f.eyeSize * R * 0.16);
      const lidScale = Math.max(0.08, 1 - st.blinkAmount);
      const lidCut = eyeY - eyeR + f.lidDroop * eyeR * 1.7;

      [-1, 1].forEach((dir) => {
        const ex = cx + dir * eyeDX;

        ctx!.save();
        ctx!.beginPath();
        ctx!.rect(ex - eyeR * 1.5, lidCut, eyeR * 3, eyeR * 3.5);
        ctx!.clip();

        ctx!.fillStyle = "rgba(255,255,255,0.94)";
        ctx!.beginPath();
        ctx!.ellipse(ex, eyeY, eyeR, eyeR * lidScale, 0, 0, Math.PI * 2);
        ctx!.fill();

        if (lidScale > 0.25) {
          const pupilY = eyeY + f.pupilDrop * eyeR * 0.5;
          const pupilR = eyeR * f.pupilSize;
          ctx!.fillStyle = "rgba(12,10,22,0.94)";
          ctx!.beginPath();
          ctx!.arc(ex, pupilY, pupilR, 0, Math.PI * 2);
          ctx!.fill();

          ctx!.fillStyle = "rgba(255,255,255,0.8)";
          ctx!.beginPath();
          ctx!.arc(ex - pupilR * 0.32, pupilY - pupilR * 0.32, pupilR * 0.22, 0, Math.PI * 2);
          ctx!.fill();
        }
        ctx!.restore();

        // heavy-lid crease line, only visible when there's real droop
        if (f.lidDroop > 0.15) {
          ctx!.strokeStyle = "rgba(12,10,22,0.55)";
          ctx!.lineWidth = Math.max(1.5, eyeR * 0.16);
          ctx!.lineCap = "round";
          ctx!.beginPath();
          ctx!.moveTo(ex - eyeR * 1.05, lidCut + eyeR * 0.12);
          ctx!.quadraticCurveTo(ex, lidCut - eyeR * 0.22, ex + eyeR * 1.05, lidCut + eyeR * 0.12);
          ctx!.stroke();
        }
      });

      // mouth: quadratic curve; open mouths get an ellipse
      const mouthY = cy + R * 0.38;
      const mouthW = f.mouthWidth * R * 0.7;
      if (f.mouthOpen > 0.35) {
        ctx!.fillStyle = "rgba(12,10,22,0.85)";
        ctx!.beginPath();
        ctx!.ellipse(
          cx,
          mouthY,
          mouthW * 0.5,
          f.mouthOpen * R * 0.18,
          0,
          0,
          Math.PI * 2
        );
        ctx!.fill();
      } else {
        const dark = "rgba(12,10,22,0.88)";
        const lip = `rgba(120, 74, 42, 0.94)`;
        ctx!.strokeStyle = f.mouthThickness > 0.3 ? lip : dark;
        ctx!.lineWidth = Math.max(2, R * (0.018 + f.mouthThickness * 0.11));
        ctx!.lineCap = "round";
        ctx!.beginPath();
        ctx!.moveTo(cx - mouthW / 2, mouthY);
        ctx!.quadraticCurveTo(
          cx,
          mouthY + f.mouthCurve * R * 0.22,
          cx + mouthW / 2,
          mouthY
        );
        ctx!.stroke();

        // thin dark outline on top of a thick lip band, like Pepe's line
        if (f.mouthThickness > 0.3) {
          ctx!.strokeStyle = dark;
          ctx!.lineWidth = Math.max(1, R * 0.014);
          ctx!.stroke();
        }
      }

      rafRef.current = requestAnimationFrame(frame);
    }

    rafRef.current = requestAnimationFrame(frame);
    return () => {
      window.removeEventListener("resize", resize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" />;
}
