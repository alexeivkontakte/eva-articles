// v07 (V07-03): многоуровневые гексы — nested hex grid levels revealed by zoom.
//
// One origin, one base step. Level k is the same pointy-top "odd-r" lattice as the world base
// grid (hex.js, R0 = 1 km), derived as R_k = R0 / 2^k from the SAME origin (0, 0):
// the odd-r centers form the triangular lattice <u, v> with u = (W, 0), v = (W/2, H)
// (W = √3·R, H = 1.5·R), and a parent's lattice is <2u_k, 2v_k> ⊂ level-k lattice, so every
// parent center is exactly a fine-level center. Zooming subdivides in place — the grid never
// "jumps" or re-phases between levels.
//
// The level is picked from cam.scale (css px per km) inside render/map.js as a view-level
// detail overlay only: no data reindexing (SPEC V07-03 forbids naive index division; fine
// levels here are pure geometry with stable level ids `hexL<k>:c:r`, the data chunk ETL is a
// separate A-series line). window.__hexLevels exposes the formulas for smoke/unit checks.

export const SQRT3 = Math.sqrt(3);
export const HEX_BASE_R_KM = 1; // world.json A01: base grid R = 1 km

// Scale thresholds in css px per km: on crossing one upward, level-k nested grid lines draw.
// Chosen so a level's hex is ≥ ~7 px wide at its debut and ≥ ~14 px at its debut as `levelFor`
// (0.8 → level 0, 2 → 0, 6 → 1, 20 → 3 — four readable steps across the app's zoom range).
export const HEX_LEVEL_SCALES = Object.freeze([0, 4, 8, 16]);
export const HEX_MAX_LEVEL = HEX_LEVEL_SCALES.length - 1;

/** Level-k hex radius in km: derived from the single base step, R_k = R0 / 2^k. */
export function levelRadius(k) {
  const kk = Math.max(0, Math.min(HEX_MAX_LEVEL, k | 0));
  return HEX_BASE_R_KM / (1 << kk);
}

/** Active level for a camera scale (css px per km): how many thresholds the scale passed. */
export function levelFor(scale, maxLevel = HEX_MAX_LEVEL) {
  let k = 0;
  for (let i = 1; i < HEX_LEVEL_SCALES.length; i++) if (scale >= HEX_LEVEL_SCALES[i]) k = i;
  return Math.min(k, Math.max(0, maxLevel | 0));
}

/** Level geometry from the same origin/step formulas as hex.js: {R, W, H, corners}. */
export function levelGeom(k) {
  const R = levelRadius(k);
  const corners = [];
  for (let n = 0; n < 6; n++) {
    const a = ((60 * n - 30) * Math.PI) / 180;
    corners.push([R * Math.cos(a), R * Math.sin(a)]);
  }
  return { R, W: SQRT3 * R, H: 1.5 * R, corners };
}

/** Center of level-k cell (c, r) — the one-origin formula; matches hex.js at k = 0. */
export function center(c, r, k) {
  const g = levelGeom(k);
  return [g.W * (c + 0.5 * (((r % 2) + 2) % 2)), g.H * r];
}

/**
 * Level-k cells whose centers fall inside the world rectangle [x0..x1]×[y0..y1]
 * (optionally clamped to the world extent). Returns [{c, r, id, x, y}].
 */
export function centersNear(x, y, k, halfW = 0, halfH = 0) {
  return latticeRect(x - halfW, y - halfH, x + halfW, y + halfH, k);
}

export function latticeRect(x0, y0, x1, y1, k, worldW = Infinity, worldH = Infinity) {
  const g = levelGeom(k);
  const out = [];
  const r0 = Math.floor(y0 / g.H) - 1, r1 = Math.ceil(y1 / g.H) + 1;
  for (let r = r0; r <= r1; r++) {
    const off = 0.5 * (((r % 2) + 2) % 2);
    const c0 = Math.floor(x0 / g.W - off), c1 = Math.ceil(x1 / g.W - off);
    for (let c = c0; c <= c1; c++) {
      const px = g.W * (c + off), py = g.H * r;
      if (px < -g.R || py < -g.R || px > worldW + g.R || py > worldH + g.R) continue;
      out.push({ c, r, id: `hexL${k}:${c}:${r}`, x: px, y: py });
    }
  }
  return out;
}

// Smoke/unit hook (see tests/test_hex_levels.py + docs/evidence/v07/hex smoke): the pure
// formulas above stay the single source of truth; map.js keeps this object current.
if (typeof window !== "undefined") {
  window.__hexLevels = { levelFor, levelRadius, levelGeom, center, centersNear, latticeRect, HEX_LEVEL_SCALES };
}
