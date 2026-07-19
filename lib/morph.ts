// The morph rig. Everything here is plain data + tiny helpers, so tuning
// "make pepe's mouth wider" is a one-line edit.
//
// Topology: every meme is described against the SAME 32 control points,
// spaced evenly around a circle (index 0 = straight up, clockwise).
// A meme's shape signature is just a radial offset per point: how far
// it pushes the silhouette out (+) or in (-) at that angle, in units of
// base radius. The live creature is the weighted sum of all signatures
// using the market blend weights -> one body, continuously renegotiated.

export const N_POINTS = 32;

export type FaceParams = {
  eyeSpacing: number; // 0..1, fraction of body half-width between eyes
  eyeSize: number; // 0..1
  eyeHeight: number; // -1..1, vertical position (negative = higher)
  pupilDrop: number; // 0..1, sad downward pupils
  pupilSize: number; // 0..1, fraction of the eye the pupil fills (Pepe: huge)
  lidDroop: number; // 0..1, how much a heavy eyelid covers the top of the eye
  mouthCurve: number; // -1 (frown) .. 1 (smile)
  mouthWidth: number; // 0..1
  mouthOpen: number; // 0..1
  mouthThickness: number; // 0..1, thin dark line -> thick lip band
};

// signatures in the table below only need to override what makes them
// distinctive - anything omitted falls back to NEUTRAL_FACE via getSignature()
type PartialFace = Partial<FaceParams>;

export type MemeSignature = {
  offsets: number[]; // N_POINTS radial offsets
  face: PartialFace;
  hue: number;
  sat: number;
  light: number;
};

// ---- shape authoring helpers ----

function zeros(): number[] {
  return new Array(N_POINTS).fill(0);
}

// add a smooth bump centered at `angleDeg` (0 = top, clockwise),
// `widthDeg` wide, `height` tall (negative = dent). cosine falloff.
function bump(
  offsets: number[],
  angleDeg: number,
  widthDeg: number,
  height: number
): number[] {
  for (let i = 0; i < N_POINTS; i++) {
    const a = (i / N_POINTS) * 360;
    let d = Math.abs(a - ((angleDeg % 360) + 360) % 360);
    if (d > 180) d = 360 - d;
    if (d < widthDeg / 2) {
      const t = d / (widthDeg / 2); // 0 at center, 1 at edge
      offsets[i] += height * (0.5 + 0.5 * Math.cos(t * Math.PI));
    }
  }
  return offsets;
}

// uniform vertical stretch/squash: positive elongates top+bottom,
// pulls in the sides
function elongate(offsets: number[], amount: number): number[] {
  for (let i = 0; i < N_POINTS; i++) {
    const a = (i / N_POINTS) * Math.PI * 2;
    offsets[i] += amount * (Math.abs(Math.cos(a)) - 0.5) * 2 * 0.5;
  }
  return offsets;
}

const NEUTRAL_FACE: FaceParams = {
  eyeSpacing: 0.5,
  eyeSize: 0.5,
  eyeHeight: -0.3,
  pupilDrop: 0,
  pupilSize: 0.45,
  lidDroop: 0.1,
  mouthCurve: 0.1,
  mouthWidth: 0.5,
  mouthOpen: 0.1,
  mouthThickness: 0.14,
};

// ---- the signatures ----
// hand-authored for memes people will recognize; anything not listed
// falls through to a deterministic procedural signature below.

const SIGNATURES: Record<string, MemeSignature> = {
  pepe: {
    // twin head-lobes with a center notch, wide bulging cheeks,
    // tapered (not sharp) chin - the actual recognizable silhouette
    offsets: bump(
      bump(
        bump(
          bump(
            bump(bump(zeros(), -20, 32, 0.16), 20, 32, 0.16),
            0,
            16,
            -0.05
          ),
          -98,
          55,
          0.3
        ),
        98,
        55,
        0.3
      ),
      180,
      100,
      -0.09
    ),
    face: {
      eyeSpacing: 0.42,
      eyeSize: 0.85,
      eyeHeight: -0.08,
      pupilDrop: 0,
      pupilSize: 0.82,
      lidDroop: 0.42,
      mouthCurve: -0.05,
      mouthWidth: 0.85,
      mouthOpen: 0,
      mouthThickness: 0.5,
    },
    hue: 100,
    sat: 45,
    light: 46,
  },
  dogecoin: {
    // pointy ears, round cheeks, small snout
    offsets: bump(
      bump(bump(bump(zeros(), -38, 26, 0.34), 38, 26, 0.34), 100, 60, 0.08),
      180,
      50,
      0.1
    ),
    face: {
      eyeSpacing: 0.45,
      eyeSize: 0.5,
      eyeHeight: -0.3,
      pupilDrop: 0,
      mouthCurve: 0.5,
      mouthWidth: 0.4,
      mouthOpen: 0.25,
    },
    hue: 42,
    sat: 60,
    light: 55,
  },
  "shiba-inu": {
    offsets: bump(
      bump(bump(zeros(), -40, 22, 0.4), 40, 22, 0.4),
      180,
      44,
      0.12
    ),
    face: {
      eyeSpacing: 0.42,
      eyeSize: 0.45,
      eyeHeight: -0.32,
      pupilDrop: 0,
      mouthCurve: 0.45,
      mouthWidth: 0.38,
      mouthOpen: 0.2,
    },
    hue: 18,
    sat: 70,
    light: 52,
  },
  bonk: {
    offsets: bump(
      bump(bump(zeros(), -36, 24, 0.32), 36, 24, 0.32),
      170,
      60,
      0.1
    ),
    face: {
      eyeSpacing: 0.5,
      eyeSize: 0.6,
      eyeHeight: -0.3,
      pupilDrop: 0,
      mouthCurve: 0.6,
      mouthWidth: 0.55,
      mouthOpen: 0.4,
    },
    hue: 27,
    sat: 85,
    light: 55,
  },
  floki: {
    offsets: bump(
      bump(bump(zeros(), -42, 20, 0.36), 42, 20, 0.36),
      180,
      40,
      0.14
    ),
    face: {
      eyeSpacing: 0.44,
      eyeSize: 0.5,
      eyeHeight: -0.34,
      pupilDrop: 0,
      mouthCurve: 0.4,
      mouthWidth: 0.4,
      mouthOpen: 0.2,
    },
    hue: 14,
    sat: 75,
    light: 50,
  },
  dogwifhat: {
    // beanie: flat-top block up top, otherwise soft round
    offsets: bump(bump(zeros(), 0, 56, 0.3), 180, 60, 0.06),
    face: {
      eyeSpacing: 0.4,
      eyeSize: 0.42,
      eyeHeight: -0.2,
      pupilDrop: 0.15,
      mouthCurve: 0.05,
      mouthWidth: 0.3,
      mouthOpen: 0.05,
    },
    hue: 36,
    sat: 45,
    light: 60,
  },
  "mog-coin": {
    offsets: bump(bump(zeros(), -46, 22, 0.3), 46, 22, 0.3),
    face: {
      eyeSpacing: 0.55,
      eyeSize: 0.55,
      eyeHeight: -0.35,
      pupilDrop: 0,
      mouthCurve: 0.3,
      mouthWidth: 0.45,
      mouthOpen: 0.1,
    },
    hue: 280,
    sat: 40,
    light: 55,
  },
  popcat: {
    // cat ears + gigantic open mouth
    offsets: bump(
      bump(bump(zeros(), -45, 22, 0.28), 45, 22, 0.28),
      180,
      80,
      0.14
    ),
    face: {
      eyeSpacing: 0.5,
      eyeSize: 0.5,
      eyeHeight: -0.4,
      pupilDrop: 0,
      mouthCurve: 0,
      mouthWidth: 0.9,
      mouthOpen: 1,
    },
    hue: 50,
    sat: 80,
    light: 55,
  },
  wojak: {
    // long, drooping, narrow
    offsets: bump(elongate(zeros(), 0.3), 180, 90, 0.08),
    face: {
      eyeSpacing: 0.4,
      eyeSize: 0.35,
      eyeHeight: -0.25,
      pupilDrop: 0.8,
      mouthCurve: -0.7,
      mouthWidth: 0.35,
      mouthOpen: 0.05,
    },
    hue: 30,
    sat: 5,
    light: 68,
  },
  "based-brett": {
    offsets: bump(bump(bump(zeros(), -30, 30, 0.18), 30, 30, 0.18), 0, 80, 0.1),
    face: {
      eyeSpacing: 0.65,
      eyeSize: 0.7,
      eyeHeight: -0.45,
      pupilDrop: 0,
      mouthCurve: 0.4,
      mouthWidth: 0.7,
      mouthOpen: 0.3,
    },
    hue: 205,
    sat: 55,
    light: 55,
  },
  turbo: {
    offsets: bump(
      bump(bump(zeros(), -26, 30, 0.2), 26, 30, 0.2),
      180,
      120,
      0.12
    ),
    face: {
      eyeSpacing: 0.7,
      eyeSize: 0.75,
      eyeHeight: -0.5,
      pupilDrop: 0,
      mouthCurve: 0.1,
      mouthWidth: 0.8,
      mouthOpen: 0.2,
    },
    hue: 132,
    sat: 55,
    light: 48,
  },
  fartcoin: {
    // amorphous, lumpy all over
    offsets: bump(
      bump(bump(bump(zeros(), 20, 50, 0.14), 130, 44, 0.12), 230, 50, 0.16),
      320,
      40,
      0.1
    ),
    face: {
      eyeSpacing: 0.5,
      eyeSize: 0.5,
      eyeHeight: -0.3,
      pupilDrop: 0.2,
      mouthCurve: 0.8,
      mouthWidth: 0.5,
      mouthOpen: 0.3,
    },
    hue: 285,
    sat: 50,
    light: 60,
  },
};

export const KNOWN_MEME_IDS = Object.keys(SIGNATURES);

// deterministic procedural signature for unknown coins: a few stable
// lumps derived from the id hash, neutral face, hashed hue. Same coin
// always looks the same.
function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

const proceduralCache: Record<string, MemeSignature> = {};

export function getSignature(id: string): MemeSignature {
  const key = id.toLowerCase();
  if (SIGNATURES[key]) {
    const raw = SIGNATURES[key];
    return { ...raw, face: { ...NEUTRAL_FACE, ...raw.face } };
  }
  if (proceduralCache[key]) return proceduralCache[key];

  const h = hashString(key);
  const offsets = zeros();
  // three stable lumps at hash-derived angles
  bump(offsets, h % 360, 40 + (h % 30), 0.1 + ((h >> 3) % 10) / 100);
  bump(offsets, (h >> 5) % 360, 36 + ((h >> 7) % 24), 0.08 + ((h >> 9) % 8) / 100);
  bump(offsets, (h >> 11) % 360, 44, 0.06);

  const sig: MemeSignature = {
    offsets,
    face: { ...NEUTRAL_FACE, mouthCurve: ((h % 100) / 100) * 0.6 - 0.2 },
    hue: h % 360,
    sat: 50 + (h % 20),
    light: 48 + ((h >> 4) % 12),
  };
  proceduralCache[key] = sig;
  return sig;
}

export function neutralFace(): FaceParams {
  return { ...NEUTRAL_FACE };
}
