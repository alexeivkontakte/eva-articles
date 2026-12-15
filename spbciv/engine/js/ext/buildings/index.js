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
const MAX_PARALLEL = 4; // STARVATION-01: пачка из 8 чанков (2–4 МБ) вываливала на main один каскад
// long-task'ов в момент переключения (toggle-opt/root_cause.txt); 4 + idle-насос — без деградации.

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
          paintCell(cell); // STARVATION-01 attempt2: чанк красится в живой кэш; голый requestDraw
          // только блитил старый кэш, и следующая волна ждала полного renderStatic (starvation §3а)
        }
      })
      .catch((e) => { globalThis.__bldErr = String(e && e.message || e); console.warn("buildings chunk fail:", cell.file, e); })
      .finally(() => {
        state.inflight--; cell.loading = false;
        schedulePump(); // STARVATION-01 attempt2: очередь качаем сами, вне пути рендера
      });
  };

  const PUMP_QUIET_MS = 1200, PUMP_EMPTY_WAVES = 3, PUMP_STARTS_PER_TICK = 2;
  // paintCell — инкрементальная дорисовка чанка в статический кэш (main.paintStaticRegion).
  // STARVATION-01 attempt2: в окне «клик + 1200 мс» краска откладывается (pendingPaint) — иначе
  // мазок уже идущего в сети чанка попадает в первый кадр клика (desktop метро-OFF 214 мс в
  // первом замере attempt2). Флэш — по таймеру и через насос, когда окно истекло.
  const pendingPaint = [];
  const inClickWindow = () => {
    const ua = typeof app.userActivityAt === "function" ? app.userActivityAt() : 0;
    return performance.now() - ua < PUMP_QUIET_MS;
  };
  const paintCellNow = (cell) => {
    if (!cell.byCover || typeof app.paintStaticRegion !== "function") return;
    app.paintStaticRegion(cell.bbox, (ctx) => {
      for (const [cov, rec] of cell.byCover) {
        ctx.fillStyle = FILL[cov] || FILL.unknown;
        ctx.fill(rec.path, "evenodd");
      }
    });
  };
  const flushPaints = () => {
    while (pendingPaint.length && !inClickWindow()) paintCellNow(pendingPaint.shift());
  };
  const paintCell = (cell) => {
    if (!cell.byCover || typeof app.paintStaticRegion !== "function") return;
    if (inClickWindow()) {
      if (!pendingPaint.includes(cell)) {
        pendingPaint.push(cell);
        setTimeout(flushPaints, PUMP_QUIET_MS + 50);
      }
      return;
    }
    paintCellNow(cell);
  };

  // Насос чанков (условия родителя, DELTA_20261214 §6 attempt2): только до полного схождения
  // пирамиды ТЕКУЩЕГО vp; пауза в окне «клик + 1200 мс» (до отрисованного кадра клика);
  // старт после 3 пустых волн, сброс при смене vp. Порог minRpx как в render/map.js.
  let pumpQueued = false, emptyWaves = 0;
  const whenIdle = typeof requestIdleCallback === "function"
    ? (fn) => requestIdleCallback(fn, { timeout: 1500 })
    : (fn) => setTimeout(fn, 250);
  const pumpQueue = () => {
    const vp = state.lastVp;
    if (!vp) return 0;
    const R = app.w && app.w.grid ? app.w.grid.R : null;
    const rpx = R ? R * vp.s : null;
    let started = 0;
    for (const [list, minRpx] of [[state.l2, 1.5], [state.l1, 6]]) {
      if (rpx != null && rpx < minRpx) continue;
      for (const cell of list) {
        if (cell.path || cell.loading) continue;
        if (cell.bbox[2] < vp.x0 || cell.bbox[0] > vp.x1 || cell.bbox[3] < vp.y0 || cell.bbox[1] > vp.y1) continue;
        startLoad(cell);
        if (++started >= PUMP_STARTS_PER_TICK || state.inflight >= MAX_PARALLEL) return started; // ~2 чанка ≈ ≤4 МиБ/такт
      }
    }
    return started;
  };
  const schedulePump = () => {
    if (pumpQueued) return;
    pumpQueued = true;
    whenIdle(() => {
      pumpQueued = false;
      const now = performance.now();
      const ua = typeof app.userActivityAt === "function" ? app.userActivityAt() : 0;
      if (now - ua < PUMP_QUIET_MS) { // окно клика: ни fetch, ни краски до отрисованного кадра + гистерезиса
        const cda = typeof app.clickDrawnAt === "function" ? app.clickDrawnAt() : 0;
        if (cda && now - cda >= PUMP_QUIET_MS) { /* кадр клика отрисован, окно истекло */ }
        else { setTimeout(schedulePump, 250); return; }
      }
      flushPaints();
      const started = pumpQueue();
      if (started === 0 && state.inflight === 0) {
        if (++emptyWaves >= PUMP_EMPTY_WAVES) return; // пирамида текущего vp сошлась — насос спит
      } else emptyWaves = 0;
      schedulePump();
    });
  };

  const drawLevel = (ctx, vp, list) => {
    if (vp !== state.lastVp) { state.lastVp = vp; emptyWaves = 0; schedulePump(); } // STARVATION-01: новая цель — насос просыпается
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

  schedulePump(); // STARVATION-01 attempt2: сходимость в idle, не в первом кадре

  app.buildingsStats = () => ({
    chunks_l1: state.l1.length, chunks_l2: state.l2.length,
    loaded_l1: state.l1.filter((c) => c.path).length,
    loaded_l2: state.l2.filter((c) => c.path).length,
    drawn_l1: state.drawn.l1, drawn_l2: state.drawn.l2,
    inflight: state.inflight,
  });
  app.buildingsDebug = () => state.debug;
}
