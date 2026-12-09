// V07-04: слой реальной застройки (SPEC_V07 §3.4, ADR-006) — LOD-пирамида l1/l2 из OSM
// (ODbL © OpenStreetMap contributors, срез 2026-12-01; манифест data/layers/buildings/manifest.json).
// Чанки адаптивного квадрант-дерева грузятся по мере надобности: bbox чанка (EPSG:4326)
// проецируется в мир через тот же world_fit, что и ext/water; тело чанка — gzip-GeoJSON,
// разворачивается DecompressionStream. Геометрия каждого чанка один раз становится Path2D
// в мировых координатах (км), отрисовка — только чанки, попавшие в вьюпорт.
// Пороги режимов (q = cam.scale/fitScale, SPEC §2.2): l2 с 1.5, l1 с 6 — город и локаль.
// Наложение l2 на l1 в историческом поясе заметно лишь как более плотная штриховка —
// сознательное упрощение v1 (задокументировано в ADR-006 «Последствия»).
import { createProj, projectFeature } from "../water/proj.js";

const BASE = new URL("../../../../data/layers/buildings/", import.meta.url);
const FILL = {
  built: "rgba(58,44,32,0.55)",
  forest: "rgba(38,66,40,0.5)",
  park: "rgba(64,98,54,0.5)",
  meadow: "rgba(96,116,64,0.42)",
  water: "rgba(20,60,100,0.5)",
  other: "rgba(74,66,56,0.42)",
  unknown: "rgba(74,66,56,0.32)",
};
const MAX_PARALLEL = 8;

async function gunzipJson(buf) {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).json();
}

export async function install(app) {
  const proj = createProj();
  const man = await fetch(new URL("manifest.json", BASE)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!man || !man.chunks_by_level) {
    console.info("buildings: нет манифеста застройки (сначала web/tools/v07/pipelines/etl_buildings.py)");
    return;
  }
  const mk = (entry, level) => {
    const [x0, y1] = proj(entry.bbox[0], entry.bbox[1]);
    const [x1, y0] = proj(entry.bbox[2], entry.bbox[3]);
    return { level, file: entry.file, bbox: [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)],
      path: null, byCover: null, loading: false };
  };
  const state = {
    l1: man.chunks_by_level.l1.map((e) => mk(e, "l1")),
    l2: man.chunks_by_level.l2.map((e) => mk(e, "l2")),
    inflight: 0,
    drawn: { l1: 0, l2: 0 },
    debug: null,
  };

  const startLoad = (cell) => {
    cell.loading = true;
    state.inflight++;
    fetch(new URL(cell.level + "/" + cell.file, BASE))
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => (buf ? gunzipJson(buf) : null))
      .then((fc) => {
        globalThis.__bldDone = (globalThis.__bldDone || 0) + 1;
        if (fc && Array.isArray(fc.features)) {
          globalThis.__bldFeats = (globalThis.__bldFeats || 0) + fc.features.length;
          const byCover = new Map();
          for (const f of fc.features) {
            if (!f.geometry) continue;
            const p = projectFeature(f.geometry, proj);
            if (!p) continue;
            const cov = String(f.properties && f.properties.cover) || "unknown";
            let rec = byCover.get(cov);
            if (!rec) { rec = { path: new Path2D(), n: 0 }; byCover.set(cov, rec); }
            for (const poly of p.polys)
              for (const ring of poly) {
                ring.forEach(([x, y], i) => (i ? rec.path.lineTo(x, y) : rec.path.moveTo(x, y)));
                rec.path.closePath();
              }
            rec.n++;
          }
          cell.byCover = byCover;
          cell.path = true;
          app.requestDraw(); // статический кэш перерисуется штатным грязным флагом
        }
      })
      .catch((e) => { globalThis.__bldErr = String(e && e.message || e); console.warn("buildings chunk fail:", cell.file, e); })
      .finally(() => { state.inflight--; cell.loading = false; });
  };

  const drawLevel = (ctx, vp, list) => {
    let drawn = 0;
    let hits = 0;
    for (const cell of list) {
      if (cell.bbox[2] < vp.x0 || cell.bbox[0] > vp.x1 || cell.bbox[3] < vp.y0 || cell.bbox[1] > vp.y1) continue;
      hits++;
      if (!cell.path && !cell.loading && state.inflight < MAX_PARALLEL) startLoad(cell);
      if (!cell.byCover) continue;
      for (const [cov, rec] of cell.byCover) {
        ctx.fillStyle = FILL[cov] || FILL.unknown;
        ctx.fill(rec.path, "evenodd");
      }
      drawn++;
    }
    state.debug = { vp: [vp.x0, vp.y0, vp.x1, vp.y1].map((v) => Math.round(v)), hits,
      loaded: list.filter((c) => c.path).length, sample: list[0] && list[0].bbox.map((v) => Math.round(v)) };
    return drawn;
  };

  app.registerStaticLayer({ id: "buildings-l2", z: 44, minRpx: 1.5,
    visible: () => true,
    draw: (ctx, vp) => { state.drawn.l2 = drawLevel(ctx, vp, state.l2, "l2"); } });
  app.registerStaticLayer({ id: "buildings-l1", z: 45, minRpx: 6,
    visible: () => true,
    draw: (ctx, vp) => { state.drawn.l1 = drawLevel(ctx, vp, state.l1, "l1"); } });

  app.buildingsStats = () => ({
    chunks_l1: state.l1.length, chunks_l2: state.l2.length,
    loaded_l1: state.l1.filter((c) => c.path).length,
    loaded_l2: state.l2.filter((c) => c.path).length,
    drawn_l1: state.drawn.l1, drawn_l2: state.drawn.l2,
    inflight: state.inflight,
  });
  app.buildingsDebug = () => state.debug;
}
