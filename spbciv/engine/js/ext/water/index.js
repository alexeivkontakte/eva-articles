// V07-02: настоящий water-слой (SPEC_V07 §2, §3.2, A06) — независимый путь отрисовки
// реальных водных полигонов поверх базовой поверхности, без перестройки art/water.js.
//
// Данные: data/layers/spb-water.json (полигоны воды, линии русел, акватория Невской
// губы; OSM slice 2026-12-01, ODbL, внутренний датасет) и data/layers/spb-islands.json
// (острова, Geofabrik spb 2026-12-04). source_note в самих файлах.
//
// Проекция: наследованный affine world_fit (docs/adr/2026-12-09-spbciv-projection-geometry.md,
// version v07-01-fallback) — те же коэффициенты, что в research/projection/world_fit.py
// и в fixture-тестах; расхождение с эллипсоидом — в docs/evidence/v07/projection/control_report.json.
//
// z-порядок: полигоны воды 46 (под реками/границами 50), линии русел 47, контуры
// островов 48. fill 'evenodd' поддерживает holes MultiPolygon. Сетка гексов и линзы
// остаются поверх (SPEC: линзы не заменяют географию).
import { createProj, projectFeature } from "./proj.js";

const DEEP = "rgba(15,54,99,0.88)";     // глубокая холодная синева (SPEC §2.1)
const SHALLOW_EDGE = "rgba(126,196,235,0.30)";
const RIVER = "rgba(84,166,212,0.9)";
const ISLAND_EDGE = "rgba(232,226,207,0.55)";

function prep(items) {
  const out = [];
  for (const f of items) {
    if (!f || !f.geometry) continue;
    const g = f.geometry;
    if (!g.coordinates || !Array.isArray(g.coordinates)) continue;
    const p = projectFeature(g, createProj());
    if (!p) continue;
    out.push({ f, p });
  }
  return out;
}

function strokeWorld(ctx, vp, worldPx, style, paint) {
  ctx.lineWidth = Math.max(0.35, worldPx / vp.s);
  ctx.strokeStyle = style;
  paint();
}

export function install(app) {
  const state = { polys: [], lines: [], islands: [], ready: false,
                  drawn: { polys: 0, lines: 0, islands: 0 } };

  const fillPolys = (ctx, vp, list, fillStyle, edgeStyle) => {
    for (const it of list) {
      if (it.p.x1 < vp.x0 || it.p.x0 > vp.x1 || it.p.y1 < vp.y0 || it.p.y0 > vp.y1) continue;
      const path = new Path2D();
      for (const poly of it.p.polys)            // [[outer, ...holes], ...]
        for (const ring of poly) {
          ring.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
          path.closePath();
        }
      ctx.fillStyle = fillStyle;
      ctx.fill(path, "evenodd");
      if (edgeStyle) strokeWorld(ctx, vp, 1.1, edgeStyle, () => ctx.stroke(path));
      state.drawn.polys++;
    }
  };

  const strokeLines = (ctx, vp, list, style, widthPx) => {
    for (const it of list) {
      if (it.p.x1 < vp.x0 || it.p.x0 > vp.x1 || it.p.y1 < vp.y0 || it.p.y0 > vp.y1) continue;
      const path = new Path2D();
      for (const line of it.p.lines)
        line.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
      ctx.lineCap = "round";
      strokeWorld(ctx, vp, widthPx, style, () => ctx.stroke(path));
      state.drawn.lines++;
    }
  };

  const islandOutlines = (ctx, vp) => {
    for (const it of state.islands) {
      if (it.p.x1 < vp.x0 || it.p.x0 > vp.x1 || it.p.y1 < vp.y0 || it.p.y0 > vp.y1) continue;
      const path = new Path2D();
      for (const poly of it.p.polys)
        for (const ring of poly) {
          ring.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
          path.closePath();
        }
      strokeWorld(ctx, vp, 1.0, ISLAND_EDGE, () => ctx.stroke(path));
      state.drawn.islands++;
    }
  };

  const dataReady = (d) => Array.isArray(d && d.features) && d.features.length > 0;

  const load = (path) => fetch(path).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([load("data/layers/spb-water.json"), load("data/layers/spb-islands.json")])
    .then(([water, islands]) => {
      if (dataReady(water)) {
        const feats = water.features.filter((f) => !String(f.kind || "").startsWith("island_"));
        state.polys = prep(feats.filter((f) => f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon"));
        state.lines = prep(feats.filter((f) => f.geometry.type === "LineString" || f.geometry.type === "MultiLineString"));
      }
      if (dataReady(islands))
        state.islands = prep(islands.features);
      state.ready = state.polys.length + state.lines.length + state.islands.length > 0;
      app.requestDraw();
    });

  app.registerStaticLayer({ id: "water-geo-polys", z: 46, minRpx: 1.2,
    visible: () => state.ready,
    draw: (ctx, vp) => fillPolys(ctx, vp, state.polys, DEEP, SHALLOW_EDGE) });

  app.registerStaticLayer({ id: "water-geo-lines", z: 47, minRpx: 2.5,
    visible: () => state.ready,
    draw: (ctx, vp) => strokeLines(ctx, vp, state.lines, RIVER, 1.5) });

  app.registerStaticLayer({ id: "water-geo-islands", z: 48, minRpx: 2.0,
    visible: () => state.ready && state.islands.length > 0,
    draw: islandOutlines });

  // Хук приёмки (CDP-смоук smoke_water.py): состояние слоя и статистика отрисовки.
  app.waterGeo = state;
}
