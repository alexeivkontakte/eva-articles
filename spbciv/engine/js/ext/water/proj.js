// Проекция WGS84 -> игровые world-юниты v04: JS-порт research/projection/world_fit.py
// (version v07-01-fallback; ADR docs/adr/2026-12-09-spbciv-projection-geometry.md).
// Коэффициенты — МНК по fixtures/control_points.json; сверка на 27 публичных точках в
// docs/evidence/v07/projection/control_report.json (допуски по осям там же).
// Вход: [lon, lat] в градусах (порядок не смешивать, SPEC §3.1).

export const PROJ_VERSION = "v07-01-fallback";
const A = 55.99888300457416, B = -1590.5578030198412;
const C = -3470.8324930601393, D = 4602.124140486309;

const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

export function createProj() {
  return (lon, lat) => [A * lon + B, C * mercY(lat) + D];
}

// geometry (GeoJSON-like) -> {polys:[[[outer],[hole..]],...], lines:[[[x,y],...],...], x0..y1}
// null для неподдерживаемых типов.
export function projectFeature(g, proj) {
  const out = { polys: [], lines: [], x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const eat = (x, y) => {
    if (x < out.x0) out.x0 = x;
    if (y < out.y0) out.y0 = y;
    if (x > out.x1) out.x1 = x;
    if (y > out.y1) out.y1 = y;
  };
  const ring = (coords) => coords.map(([lon, lat]) => {
    const p = proj(lon, lat);
    eat(p[0], p[1]);
    return p;
  });
  switch (g.type) {
    case "Polygon": out.polys.push(g.coordinates.map(ring)); break;
    case "MultiPolygon": for (const poly of g.coordinates) out.polys.push(poly.map(ring)); break;
    case "LineString": out.lines.push(ring(g.coordinates)); break;
    case "MultiLineString": for (const l of g.coordinates) out.lines.push(ring(l)); break;
    default: return null;
  }
  return out;
}
