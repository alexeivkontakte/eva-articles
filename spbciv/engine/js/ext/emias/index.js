// SPbCiv V08 hotfix (SPEC_V08 §7.2 «Геокодирование без псевдоточности», EMI01).
// Слой «Медицинские организации»: рисует ТОЛЬКО точки с geo_quality из RENDERABLE
// (verified_site или source_point — координата из исходника, без искусственного
// spread-смещения). centroid_spread/district_anchor_spread/unresolved_centroid
// (geo_quality=approximate_area/unresolved) на карту НЕ наносятся: они доступны в
// app.emias.list() с отметкой «адрес на карте не подтверждён». районная статистика
// строится по district_fips, не по этим точкам. Счётчики на карте и в списке —
// раздельно (без ложного «420 на карте»). Данные: v04/data/emias.json (geo_quality
// расставляет scripts/build_emias.py из geocode_method; ничего не выдумывается).
const LON0 = 28.4, LAT0 = 60.3, KY = 111.32; // та же проекция мира, что у n4rail/roshinoMap
const KX = 111.32 * Math.cos((59.9 * Math.PI) / 180);
const xy = (lon, lat) => [(lon - LON0) * KX, (LAT0 - lat) * KY];
const RENDERABLE = new Set(["verified_site", "source_point"]);
const NOT_CONFIRMED = "адрес на карте не подтверждён";

export async function install(app) {
  const data = await app.loadData("emias").catch(() => null);
  if (!data || !Array.isArray(data.orgs) || !data.orgs.length) {
    console.info("emias: нет данных (data/emias.json) — слой не зарегистрирован");
    return;
  }
  const points = [];
  let hidden = 0;
  for (const o of data.orgs) {
    const q = o.geo_quality;
    if (RENDERABLE.has(q) && Number.isFinite(o.lat) && Number.isFinite(o.lon)) {
      const [x, y] = xy(o.lon, o.lat);
      points.push({ x, y, name: o.official_name, org: o });
    } else {
      hidden++; // approximate_area / unresolved — на карте их нет вовсе
    }
  }
  let enabled = false, drawn = 0;
  app.registerStaticLayer({
    id: "emiasSites", z: 85,
    draw(ctx, vp, w, o) {
      drawn = 0;
      if (!enabled) return;
      const s = vp.s, pad = 90 / s;
      for (const p of points) {
        if (p.x < vp.x0 - pad || p.x > vp.x1 + pad || p.y < vp.y0 - pad || p.y > vp.y1 + pad) continue;
        const [sx, sy] = o.toScreen(p.x, p.y);
        ctx.beginPath();
        ctx.arc(sx, sy, 4.2, 0, 6.2832);
        ctx.fillStyle = "#d24b4b";
        ctx.fill();
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = "rgba(20,20,25,0.75)";
        ctx.stroke();
        drawn++;
      }
    },
  });
  try {
    app.ui.addMapToggle({
      id: "emias_sites", label: "Медицинские организации", icon: "l-people",
      title: `Точки — только подтверждённые адреса (${points.length} из ${data.orgs.length}); ` +
             `${hidden} организаций без точки: ${NOT_CONFIRMED}. Юрлиц/площадок и точек — отдельные числа.`,
      default: false,
      get: () => enabled,
      set: (v) => { enabled = !!v; app.invalidate && app.invalidate(); app.requestDraw(); },
    });
  } catch (e) { console.info("emias: переключатель не зарегистрирован", e); }

  app.emias = {
    stats: { records_total: data.orgs.length, points_on_map: points.length, hidden_unconfirmed: hidden },
    hiddenUnconfirmed: hidden,
    get drawn() { return drawn; },
    markerAllowed: (q) => RENDERABLE.has(q),
    setEnabled(v) { enabled = !!v; app.invalidate && app.invalidate(); app.requestDraw(); },
    // EMI04 (минимальный экспорт, не рендер): фокус карты на точку ПОДТВЕРЖДЁННОЙ записи
    // (geo_quality ∈ RENDERABLE). Для approximate_area/unresolved возвращает false и НЕ
    // трогает камеру — выдуманную точку показать нельзя. Слой включается, чтобы точка была видна.
    focusOrg(id) {
      const o = data.orgs.find((x) => x.id === id);
      if (!o || !RENDERABLE.has(o.geo_quality) || !Number.isFinite(o.lat) || !Number.isFinite(o.lon)) return false;
      if (!enabled) { enabled = true; app.invalidate && app.invalidate(); }
      const [fx, fy] = xy(o.lon, o.lat);
      if (typeof app.flyTo === "function") app.flyTo(fx, fy, Math.max((app.cam && app.cam.scale) || 16, 16), 750);
      app.requestDraw();
      return true;
    },
    // Список/поиск всех записей (EMI04-интеграция в app/search.js — отдельный этап):
    list(query = "") {
      const q = String(query).toLowerCase();
      return data.orgs
        .filter((o) => !q || String(o.official_name).toLowerCase().includes(q) || String(o.address || "").toLowerCase().includes(q))
        .map((o) => ({
          id: o.id, name: o.official_name, address: o.address, district: o.district_fips,
          type: o.type, geo_quality: o.geo_quality || null,
          point_on_map: RENDERABLE.has(o.geo_quality),
          note: RENDERABLE.has(o.geo_quality) ? (o.address_note || "") : NOT_CONFIRMED,
        }));
    },
  };
}
