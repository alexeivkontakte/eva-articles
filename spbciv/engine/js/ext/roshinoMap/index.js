// Детальная карта Рощино (ТЗ «Северные земли» п.1, SPEC_V07): улицы/тропы, вода, реки, болотца,
// агрегат «Линдуловская роща» и POI поверх базовой карты. Данные — v04/data/layers/roshino-detail.json
// (OSM core+area pbf, собран web/tools/v04/pipelines/build_roshino_map.py; геометрия в км мира движка,
// POI в lon/lat по формуле из ключа projection). Ж/Д линию НЕ дублируем — она у n4rail.
// Рисует только в поясе Рощино и при cam.scale выше порога; app.roshino.{showDetail,hideDetail,focus}.
const SRC = "../../../../data/layers/roshino-detail.json";
const POI_COLOR = { station: "#d24b4b", medical: "#e4574f", culture: "#8a63d2", finance: "#2f9e63", shop: "#3b82c4", education: "#d9a13b" };

import { labelsHidden, claimLabelBox } from "../../render/labelslens.js";

export async function install(app) {
  const data = await fetch(new URL(SRC, import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!data || !data.streets) {
    console.info("roshinoMap: нет данных (сначала web/tools/v04/pipelines/build_roshino_map.py)");
    return;
  }
  const pr = data.projection;
  const toXY = (lon, lat) => [(lon - pr.lon0) * pr.kx, (pr.lat0 - lat) * pr.ky];
  const pois = (data.pois || []).map((p) => { const [x, y] = toXY(p.lon, p.lat); return { ...p, x, y }; });
  const cx = data.center[0], cy = data.center[1];

  const overlay = {
    id: "roshinoMap", z: 5, space: "world", hidden: false, counters: null,
    draw(ctx, cam) {
      const s = cam.scale;
      if (s < 2.5) return; // пояс Рощино заметен только на краевом приближении
      if (Math.abs(cam.x - cx) > cam.w / s + 8 || Math.abs(cam.y - cy) > cam.h / s + 8) return;
      const c = { water: 0, wetland: 0, rivers: 0, main: 0, roads: 0, paths: 0, lindulo: 0, poi: 0, poiLabels: 0 };
      const pathAll = (lines) => { for (const ln of lines) { ctx.moveTo(ln[0][0], ln[0][1]); for (let i = 1; i < ln.length; i++) ctx.lineTo(ln[i][0], ln[i][1]); } };
      const ringsPath = (rings) => { for (const rg of rings) { ctx.moveTo(rg[0][0], rg[0][1]); for (let i = 1; i < rg.length; i++) ctx.lineTo(rg[i][0], rg[i][1]); ctx.closePath(); } };

      // вода: полигоны сине-зелёным + подписи озёр
      ctx.fillStyle = "rgba(38,110,138,0.55)";
      ctx.strokeStyle = "rgba(90,180,200,0.7)";
      ctx.lineWidth = 1.2 / s;
      for (const w of data.water || []) { ctx.beginPath(); ringsPath(w.rings); ctx.fill(); ctx.stroke(); c.water++; }
      if (s >= 4) {
        ctx.font = `600 ${(10 / s).toFixed(3)}px Georgia`;
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(210,235,245,0.85)";
        for (const w of data.water || []) {
          if (!w.name || labelsHidden()) continue; // V07 §4: линза «Без подписей»
          const rg = w.rings[0];
          let ax = 0, ay = 0; for (const p of rg) { ax += p[0]; ay += p[1]; }
          const cx0 = ax / rg.length, cy0 = ay / rg.length;
          const [sx, sy] = cam.toScreen(cx0, cy0);
          const hw = (ctx.measureText(w.name).width * s) / 2;
          if (!claimLabelBox([sx - hw, sy - 6, sx + hw, sy + 6])) continue; // V07 §4: per-frame декластер
          c.waterLabels = (c.waterLabels || 0) + 1;
          ctx.fillText(w.name, cx0, cy0);
        }
      }
      // реки
      ctx.strokeStyle = "rgba(70,150,200,0.85)";
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.lineWidth = 3 / s; ctx.beginPath();
      for (const r of data.rivers || []) { c.rivers++; ctx.moveTo(r.hw[0][0], r.hw[0][1]); for (let i = 1; i < r.hw.length; i++) ctx.lineTo(r.hw[i][0], r.hw[i][1]); }
      ctx.stroke();
      // болота: полупрозрачная заливка + штриховка
      for (const wt of data.wetlands || []) {
        ctx.save();
        ctx.beginPath(); ringsPath(wt.rings); ctx.clip();
        ctx.fillStyle = "rgba(70,120,80,0.22)";
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const rg of wt.rings) for (const p of rg) { if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1]; }
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        ctx.strokeStyle = "rgba(120,170,110,0.5)";
        ctx.lineWidth = 1 / s;
        ctx.beginPath();
        const step = 0.25;
        for (let d = -((y1 - y0) || 1); d < (x1 - x0) + step; d += step) { ctx.moveTo(x0 + d, y0); ctx.lineTo(x0 + d + (y1 - y0), y1); }
        ctx.stroke();
        ctx.restore();
        c.wetland++;
      }
      // Линдуловская роща: зелёный полупрозрачный агрегат + подпись
      const li = data.lindulo;
      if (li && li.rings && li.rings.length) {
        ctx.beginPath(); ringsPath(li.rings);
        ctx.fillStyle = "rgba(30,120,50,0.28)";
        ctx.fill();
        ctx.strokeStyle = "rgba(40,140,60,0.65)";
        ctx.lineWidth = 3 / s;
        ctx.stroke();
        c.lindulo++;
        if (s >= 3.5 && !labelsHidden()) { // V07 §4: линза «Без подписей»
          ctx.font = `600 ${(13 / s).toFixed(3)}px Georgia`;
          ctx.textAlign = "center";
          ctx.lineWidth = 3 / s; ctx.strokeStyle = "rgba(8,12,16,0.75)";
          ctx.fillStyle = "rgba(190,235,190,0.95)";
          const [lsx, lsy] = cam.toScreen(li.labelXY[0], li.labelXY[1]);
          const lhw = (ctx.measureText(li.label).width * s) / 2;
          if (claimLabelBox([lsx - lhw, lsy - 8, lsx + lhw, lsy + 8])) { // V07 §4: per-frame декластер
            c.roshinoLabels = (c.roshinoLabels || 0) + 1;
            ctx.strokeText(li.label, li.labelXY[0], li.labelXY[1]);
            ctx.fillText(li.label, li.labelXY[0], li.labelXY[1]);
          }
        }
      }
      // улицы: тропы → дороги → главные
      if (s >= 10) {
        ctx.setLineDash([6 / s, 4 / s]);
        ctx.strokeStyle = "rgba(205,175,120,0.8)";
        ctx.lineWidth = 1.6 / s;
        ctx.beginPath();
        for (const ln of data.streets.paths || []) { pathAll([ln.hw]); c.paths++; }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = "rgba(226,210,172,0.9)";
      ctx.lineWidth = 4.5 / s;
      ctx.beginPath();
      for (const ln of data.streets.roads || []) { pathAll([ln.hw]); c.roads++; }
      ctx.stroke();
      ctx.strokeStyle = "rgba(250,236,190,0.95)";
      ctx.lineWidth = 7 / s;
      ctx.beginPath();
      for (const ln of data.streets.main || []) { pathAll([ln.hw]); c.main++; }
      ctx.stroke();
      // POI: точки 4px, подписи на большом зуме
      const r = 4 / s;
      for (const p of pois) {
        ctx.fillStyle = POI_COLOR[p.cat] || "#cfd6e4";
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.2832); ctx.fill();
        c.poi++;
      }
      if (s >= 15 && !labelsHidden()) { // V07 §4: линза «Без подписей»
        ctx.font = `600 ${(11 / s).toFixed(3)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "left";
        ctx.lineWidth = 3 / s; ctx.strokeStyle = "rgba(10,12,16,0.8)";
        ctx.fillStyle = "#eef2f8";
        for (const p of pois) {
          if (p.cat === "shop" && s < 28) continue; // лавки подписываем только вплотную
          c.poiLabels++;
          ctx.strokeText(p.name, p.x + r * 1.6, p.y + r * 0.5);
          ctx.fillText(p.name, p.x + r * 1.6, p.y + r * 0.5);
        }
      }
      this.counters = c;
    },
  };
  app.registerOverlay(overlay);
  app.roshino = {
    data,
    overlayId: "roshinoMap",
    get counters() { return overlay.counters; },
    showDetail() { overlay.hidden = false; app.requestDraw?.(); app.toast?.("Рощино: детальная карта — улицы, вода, Линдуловская роща, POI"); },
    hideDetail() { overlay.hidden = true; app.requestDraw?.(); app.toast?.("Рощино: детальная карта скрыта"); },
    focus(scale = 12) {
      overlay.hidden = false;
      if (app.fitBounds) app.fitBounds(cx - 2.2, cy - 1.6, cx + 2.2, cy + 1.6, { maxScale: scale, ms: 700 });
      else app.cam.flyTo(cx, cy, scale, 700);
    },
  };
}
