// renders test blends of the morph rig to SVG so we can eyeball the
// geometry without a browser. run: npx --yes tsx scripts/render-test.ts
import { N_POINTS, getSignature, FaceParams } from "../lib/morph";
import * as fs from "fs";

function blendPoints(weights: Record<string, number>) {
  const target = new Array(N_POINTS).fill(0);
  const face: any = {
    eyeSpacing: 0, eyeSize: 0, eyeHeight: 0, pupilDrop: 0, pupilSize: 0,
    lidDroop: 0, mouthCurve: 0, mouthWidth: 0, mouthOpen: 0, mouthThickness: 0,
  };
  let hue = 0, totalW = 0;
  Object.entries(weights).forEach(([id, w]) => {
    const sig = getSignature(id);
    for (let i = 0; i < N_POINTS; i++) target[i] += w * sig.offsets[i];
    Object.keys(face).forEach((k) => (face[k] += w * (sig.face as any)[k]));
    hue += w * sig.hue;
    totalW += w;
  });
  return { offsets: target, face: face as FaceParams, hue: hue / (totalW || 1) };
}

function toSvg(name: string, weights: Record<string, number>) {
  const { offsets, face: f, hue } = blendPoints(weights);
  const cx = 300, cy = 300, R = 170;
  const pts = offsets.map((o, i) => {
    const a = (i / N_POINTS) * Math.PI * 2 - Math.PI / 2;
    const r = Math.max(R * 0.3, R * (1 + o));
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });
  let d = "";
  for (let i = 0; i < N_POINTS; i++) {
    const p0 = pts[(i - 1 + N_POINTS) % N_POINTS];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % N_POINTS];
    const p3 = pts[(i + 2) % N_POINTS];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    if (i === 0) d += `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} `;
    d += `C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)} `;
  }
  d += "Z";

  const eyeY = cy + f.eyeHeight * R * 0.6;
  const eyeDX = f.eyeSpacing * R * 0.55;
  const eyeR = Math.max(3, f.eyeSize * R * 0.16);
  const lidCut = eyeY - eyeR + f.lidDroop * eyeR * 1.7;
  const mouthY = cy + R * 0.38;
  const mouthW = f.mouthWidth * R * 0.7;

  let mouth = "";
  if (f.mouthOpen > 0.35) {
    mouth = `<ellipse cx="${cx}" cy="${mouthY}" rx="${mouthW * 0.5}" ry="${f.mouthOpen * R * 0.18}" fill="#0c0a16" opacity="0.85"/>`;
  } else {
    const thick = Math.max(2, R * (0.018 + f.mouthThickness * 0.11));
    const color = f.mouthThickness > 0.3 ? "rgb(120,74,42)" : "rgb(12,10,22)";
    mouth = `<path d="M ${cx - mouthW / 2} ${mouthY} Q ${cx} ${mouthY + f.mouthCurve * R * 0.22} ${cx + mouthW / 2} ${mouthY}" stroke="${color}" stroke-width="${thick}" fill="none" stroke-linecap="round"/>`;
    if (f.mouthThickness > 0.3) {
      mouth += `<path d="M ${cx - mouthW / 2} ${mouthY} Q ${cx} ${mouthY + f.mouthCurve * R * 0.22} ${cx + mouthW / 2} ${mouthY}" stroke="#0c0a16" stroke-width="${Math.max(1, R * 0.014)}" fill="none" stroke-linecap="round"/>`;
    }
  }

  const eyes = [-1, 1]
    .map((dir, idx) => {
      const ex = cx + dir * eyeDX;
      const pupilR = eyeR * f.pupilSize;
      const clipId = `clip${idx}_${name.replace(/[^a-z0-9]/gi, "")}`;
      let lidLine = "";
      if (f.lidDroop > 0.15) {
        lidLine = `<path d="M ${ex - eyeR * 1.05} ${lidCut + eyeR * 0.12} Q ${ex} ${lidCut - eyeR * 0.22} ${ex + eyeR * 1.05} ${lidCut + eyeR * 0.12}" stroke="rgba(12,10,22,0.55)" stroke-width="${Math.max(1.5, eyeR * 0.16)}" fill="none" stroke-linecap="round"/>`;
      }
      return `<clipPath id="${clipId}"><rect x="${ex - eyeR * 1.5}" y="${lidCut}" width="${eyeR * 3}" height="${eyeR * 3.5}"/></clipPath>
      <g clip-path="url(#${clipId})">
        <ellipse cx="${ex}" cy="${eyeY}" rx="${eyeR}" ry="${eyeR}" fill="white" opacity="0.94"/>
        <circle cx="${ex}" cy="${eyeY + f.pupilDrop * eyeR * 0.5}" r="${pupilR}" fill="#0c0a16" opacity="0.94"/>
        <circle cx="${ex - pupilR * 0.32}" cy="${eyeY + f.pupilDrop * eyeR * 0.5 - pupilR * 0.32}" r="${pupilR * 0.22}" fill="white" opacity="0.8"/>
      </g>
      ${lidLine}`;
    })
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600">
  <rect width="600" height="600" fill="#0a0814"/>
  <path d="${d}" fill="hsl(${hue.toFixed(0)} 55% 50%)" stroke="rgba(255,255,255,0.15)" stroke-width="1.5"/>
  ${eyes}${mouth}
  <text x="300" y="580" fill="#888" font-family="monospace" font-size="16" text-anchor="middle">${name}</text>
</svg>`;
  fs.writeFileSync(`/home/claude/test-${name}.svg`, svg);
  console.log(`wrote test-${name}.svg`);
}

toSvg("pepe-pure", { pepe: 1 });
toSvg("doge-pure", { dogecoin: 1 });
toSvg("wojak-pure", { wojak: 1 });
toSvg("popcat-pure", { popcat: 1 });
toSvg("pepe60-doge25-wojak15", { pepe: 0.6, dogecoin: 0.25, wojak: 0.15 });
toSvg("even-five", { pepe: 0.2, dogecoin: 0.2, wojak: 0.2, popcat: 0.2, bonk: 0.2 });
