// N4 (ТЗ V0.6 §2): the real passenger railway Saint-Petersburg (Finlyandsky station) — Roshino on the map.
// A world-space overlay draws the line (OpenStreetMap nwfd-261201, ODbL) and its 18 stations; clicking a station
// opens a card in the right dock (km from Финляндский вокзал, the «Ласточка» service where the press release says
// it stops there, the source and its date). The top-bar «Ласточка» button runs a looping demonstration animation
// of a train along the geodesic route polyline — an animation, NOT a timetable (the caption says so on the map).
//
// Fact-check (verbatim scope): пресс-релиз ОКТЖД/СЗППК от 02.09.2016 —
//   https://ozd.rzd.ru/news/page/press/?STRUCTURE_ID=743&news_id=133422
//   «2 сентября 2016 года исполняется год с начала эксплуатации ОАО "СЗППК" скоростных электропоездов "Ласточка"
//   на участке Санкт-Петербург – Выборг» (т.е. с сентября 2015); «На сегодняшний день на участке
//   Санкт-Петербург – Выборг по рабочим дням ... курсирует четыре пары, а в выходные дни ... пять пар»;
//   «Время в пути составляет 1 час 15 минут, электропоезда следуют с остановками на станциях Удельная,
//   Зеленогорск и Рощино».
// Only those three stations plus the Финляндский terminal carry the «Ласточка» fact text; every other stop is
// labelled as a suburban-train stop, with no Lastochka claims (nothing unverified is invented).
//
// Data: ../../../../data/routes/rail-spb-roshchino.geojson (LineString, 352 pts, 60.2 km) and
//       rail-spb-roshchino-stops.geojson (18 points with name / km_along / railway tags).
// Projection (web/tools/v04/gen-world.py, the one the shipped world.json v3 was built with):
//   x = (lon − 28.40) · KX, y = (60.30 − lat) · KY, KX = 111.32·cos(59.9°) ≈ 55.83, KY = 111.32 (km).
import { esc } from "../../format.js";
import { labelsHidden, claimLabelBox } from "../../render/labelslens.js";

const LON0 = 28.4, LAT0 = 60.3, KY = 111.32;
const KX = 111.32 * Math.cos((59.9 * Math.PI) / 180);

const RELEASE = {
  date: "02.09.2016",
  who: "пресс-релиз ОКТЖД / СЗППК",
  url: "https://ozd.rzd.ru/news/page/press/?STRUCTURE_ID=743&news_id=133422",
};
const OSM_SRC = "OpenStreetMap nwfd-261201 (ODbL), оператор СЗППК, трасса 60,2 км";

// Актуальное пассажирское сообщение (SPEC_V07 §6): страница «Ласточка» АО «СЗППК», проверено 09.12.2026.
// Там опубликованы маршруты курсирования «Ласточек», включая «Санкт-Петербург – Выборг» (наш участок
// СПб — Рощино входит в него); остановочная схема и время конкретного современного рейса на странице
// НЕ опубликованы — их здесь не обещаем. Пресс-релиз 02.09.2016 остаётся исторической справкой.
const CURRENT_SRC = {
  who: "АО «СЗППК», страница «Поезда \u00abЛасточка\u00bb»",
  url: "https://ppk-piter.ru/passenger/lastochka",
  fixDate: "09.12.2026",
  fact: "«Ласточки» курсируют на маршруте Санкт-Петербург – Выборг (перевозчик АО «СЗППК»); " +
        "на участке Санкт-Петербург – Рощино, помимо ускоренных «Ласточек», ходят обычные пригородные " +
        "электропоезда — актуальные номера и время рейсов публикует официальное расписание перевозчика; " +
        "остановки и время конкретного современного рейса источником не опубликованы — " +
        "список остановок ниже и сведения «Ласточки» above даны по историческому пресс-релизу 02.09.2016.",
};

// Stations named in the press release as Lastochka stops, plus the Finlyandsky terminal of the section.
const LASTOCHKA_STOPS = new Set(["Удельная", "Зеленогорск", "Рощино"]);
const TERMINAL = "Санкт-Петербург-Финляндский";

const SERIF = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const CSS_HREF = new URL("./css/n4rail.css", import.meta.url).href;

function injectCss() {
  if (document.getElementById("n4rail-css")) return Promise.resolve();
  const l = document.createElement("link");
  l.id = "n4rail-css";
  l.rel = "stylesheet";
  l.href = CSS_HREF;
  const done = new Promise((resolve) => {
    l.onload = l.onerror = () => resolve();
    setTimeout(resolve, 1500);
  });
  document.head.appendChild(l);
  return done;
}

const xy = (lon, lat) => [(lon - LON0) * KX, (LAT0 - lat) * KY];
const fmtKm = (v) => Number(v).toFixed(1).replace(".", ",");

// cumulative arc length along the polyline → pointAt(u) in km from the start
function buildLine(coords) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    const [x0, y0] = coords[i - 1], [x1, y1] = coords[i];
    cum.push(cum[i - 1] + Math.hypot(x1 - x0, y1 - y0));
  }
  return { pts: coords, cum, length: cum[cum.length - 1] };
}
function pointAt(line, u) {
  const { pts, cum, length } = line;
  const t = Math.max(0, Math.min(length, u));
  let lo = 0, hi = cum.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= t) lo = mid; else hi = mid;
  }
  const seg = cum[hi] - cum[lo] || 1e-9;
  const f = (t - cum[lo]) / seg;
  const [x0, y0] = pts[lo], [x1, y1] = pts[hi];
  return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, heading: Math.atan2(y1 - y0, x1 - x0) };
}

// The press-release fact text for one station, or null when the release says nothing about it.
function lastochkaFact(name) {
  if (LASTOCHKA_STOPS.has(name)) {
    return {
      kind: "lastochka-stop",
      title: "«Ласточка»: станция входит в число остановок",
      body:
        "С сентября 2015 года «Ласточки» курсируют на участке Санкт‑Петербург – Выборг. " +
        "«Время в пути составляет 1 час 15 минут, электропоезда следуют с остановками на станциях " +
        "Удельная, Зеленогорск и Рощино». По рабочим дням — четыре пары, по выходным — пять пар «Ласточек».",
      quote:
        "«Время в пути составляет 1 час 15 минут, электропоезда следуют с остановками на станциях " +
        "Удельная, Зеленогорск и Рощино».",
    };
  }
  if (name === TERMINAL) {
    return {
      kind: "lastochka-terminal",
      title: "«Ласточка»: Финляндский вокзал — начало линии",
      body:
        "Отправной участок «Ласточек» — Санкт‑Петербург – Выборг (с сентября 2015 года, год эксплуатации " +
        "отмечен 02.09.2016; перевезено более 1,6 млн пассажиров). По рабочим дням — четыре пары, " +
        "по выходным — пять пар. Время в пути до Выборга — 1 час 15 минут.",
      quote:
        "«2 сентября 2016 года исполняется год с начала эксплуатации ОАО \u201cСЗППК\u201d скоростных " +
        "электропоездов \u201cЛасточка\u201d на участке Санкт‑Петербург – Выборг».",
    };
  }
  return null;
}

export async function install(app) {
  await injectCss();

  const base = new URL("../../../../data/routes/", import.meta.url);
  let lineGeo = null, stopsGeo = null;
  try {
    const [a, b] = await Promise.all([
      fetch(new URL("rail-spb-roshchino.geojson", base)).then((r) => (r.ok ? r.json() : null), () => null),
      fetch(new URL("rail-spb-roshchino-stops.geojson", base)).then((r) => (r.ok ? r.json() : null), () => null),
    ]);
    lineGeo = a; stopsGeo = b;
  } catch { /* a missing data file leaves the layer off */ }
  const lineFeature = lineGeo?.features?.find((f) => f.geometry?.type === "LineString");
  if (!lineFeature) {
    console.info("n4rail: rail-spb-roshchino.geojson not available — the layer stays off");
    return;
  }

  const line = buildLine(lineFeature.geometry.coordinates.map((p) => xy(p[0], p[1])));
  const stations = (stopsGeo?.features || [])
    .filter((f) => f.geometry?.type === "Point")
    .map((f) => {
      const p = f.properties || {};
      const [x, y] = xy(f.geometry.coordinates[0], f.geometry.coordinates[1]);
      return {
        name: String(p.name || "без названия"),
        km: Number(p.km_along) || 0,
        osm: String(p.osm_id || ""),
        kind: p.railway === "station" ? "station" : "halt",
        fact: lastochkaFact(String(p.name || "")),
        x, y,
      };
    })
    .sort((a, b) => a.km - b.km);

  // --- train demo state -------------------------------------------------------------------
  // Real «Ласточка» runs the line in about 1 h 15 min — the demo loops at the same scale
  // (60 km/h: a full ~60 km ride in a minute). Cyclic: Roshchino turn-back, back to the terminal.
  // DEMO_SPEED — км на МИЛЛИСЕКУНДУ: движок шагает по delta-ms от performance.now()
  // (trainAt(ms) умножает ms на DEMO_SPEED). 60 км/ч = 60 км / 3 600 000 мс ≈ 1.67·10⁻⁵ км/мс,
  // то есть полный ~60-километровый прогон занимает ~1 минуту демонстрации. Старая константа
  // (60/3600) читалась как км/с, но применялась к мс — гонка в 1000 раз быстрее заявленного.
  const DEMO_SPEED = 60 / 3600000; // km per ms (60 km/h) → полный прогон линии ≈ 1 минута
  const train = { on: false, t: 0, x: line.pts[0][0], y: line.pts[0][1], heading: 0, lastFrame: 0, timer: 0 };

  // --- overlays ---------------------------------------------------------------------------
  const dotR = (cam) => Math.min(0.9, Math.max(5 / cam.scale, 2.2 / cam.scale)); // world km for a ~5 px dot

  const lineOv = {
    id: "n4rail-line", z: 40, space: "world",
    hidden: false,
    draw(ctx, cam) {
      const s = cam.scale;
      const { pts } = line;
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.strokeStyle = "rgba(8,10,14,.85)";
      ctx.lineWidth = 4.2 / s;
      ctx.stroke();
      ctx.strokeStyle = "#e8c25a";
      ctx.lineWidth = 2.1 / s;
      ctx.setLineDash([9 / s, 7 / s]);
      ctx.stroke();
      ctx.setLineDash([]);
    },
  };

  const trainOv = {
    id: "n4rail-train", z: 120, space: "world",
    hidden: false,
    draw(ctx, cam) {
      const s = cam.scale;
      // stations: dots (station = ring + core, halt = small core), labels when zoomed in
      for (const st of stations) {
        const r = dotR(cam) * (st.kind === "station" ? 1.35 : 1);
        ctx.beginPath();
        ctx.arc(st.x, st.y, r * 1.9, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(8,10,14,.75)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(st.x, st.y, r, 0, Math.PI * 2);
        ctx.fillStyle = st.fact ? "#7fd4a0" : "#f8f0d8";
        ctx.fill();
      }
      // V07 §4: слой подписей — сначала пригородные станции (их приоритет выше), потом метро (73).
      // Каждая подпись идёт через общий greedy-декластер claimLabelBox (css-пиксели вьюпорта);
      // отсечённая пересечением не рисуется и попадает в счётчик dropped (app.labelStats).
      const railLabels = s >= 5 && !isMobileLabel(cam) && !labelsHidden() && !metroOv.hidden;
      if (railLabels) {
        ctx.font = `${11 / s}px ${SERIF}`;
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        for (const st of stations) {
          const rr = dotR(cam) * (st.kind === "station" ? 1.35 : 1);
          const [sx, sy] = cam.toScreen(st.x, st.y);
          const tx = st.x + rr * 2.6;
          const wpx = ctx.measureText(st.name).width * s;
          if (!claimLabelBox([sx + (tx - st.x) * s - 2, sy - 7, sx + (tx - st.x) * s + wpx + 2, sy + 7])) continue;
          ctx.fillStyle = "rgba(8,10,14,.7)";
          ctx.fillRect(tx - 2 / s, st.y - 7 / s, (wpx + 4) / s, 14 / s);
          ctx.fillStyle = "#f3dc9c";
          ctx.fillText(st.name, tx, st.y);
        }
        for (const st of metroStations) {
          const rr = dotR(cam) * 0.9;
          const [sx, sy] = cam.toScreen(st.x, st.y);
          const tx = st.x + rr * 2.2;
          const wpx = ctx.measureText("м." + st.name).width * s;
          if (!claimLabelBox([sx + (tx - st.x) * s - 1, sy - 6, sx + (tx - st.x) * s + wpx + 1, sy + 6])) continue;
          ctx.fillStyle = "rgba(8,10,14,.65)";
          ctx.fillRect(tx - 1 / s, st.y - 6 / s, wpx / s + 2 / s, 12 / s);
          ctx.fillStyle = "#d9c4e8";
          ctx.fillText("м." + st.name, tx, st.y);
        }
      }
      if (!train.on || labelsHidden()) return;
      // the train: a little EMU sprite, direction-aware, with the honest caption
      const L = 3.4, Hw = 1.15; // train box in km-ish units (scaled with zoom below)
      const k = 1 / Math.max(s / 6, 1); // keep the sprite ~constant on screen once zoomed in
      ctx.save();
      ctx.translate(train.x, train.y);
      ctx.rotate(Math.cos(train.heading) < 0 ? train.heading + Math.PI : train.heading);
      const bl = L * 14 * k, bh = Hw * 9 * k;
      ctx.fillStyle = "rgba(8,10,14,.9)";
      ctx.fillRect(-bl / 2 - 0.6 * k, -bh / 2 - 0.6 * k, bl + 1.2 * k, bh + 1.2 * k);
      ctx.fillStyle = "#2f8f4e";
      ctx.fillRect(-bl / 2, -bh / 2, bl, bh);
      ctx.fillStyle = "#f8f0d8";
      ctx.fillRect(-bl / 2 + bl * 0.08, -bh * 0.28, bl * 0.16, bh * 0.56);
      for (let i = 0; i < 3; i++) ctx.fillRect(-bl * 0.18 + i * bl * 0.22, -bh * 0.2, bl * 0.14, bh * 0.4);
      ctx.fillStyle = "#ffd75e";
      ctx.fillRect(bl / 2 - bl * 0.06, -bh * 0.3, bl * 0.05, bh * 0.22);
      ctx.fillRect(bl / 2 - bl * 0.06, bh * 0.08, bl * 0.05, bh * 0.22);
      ctx.restore();
      ctx.font = `${11 / s}px ${SERIF}`;
      ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      const cap = "демонстрационная анимация, не расписание";
      const cw = ctx.measureText(cap).width + 8 / s;
      const cy0 = train.y - 16 / s;
      ctx.fillStyle = "rgba(8,10,14,.78)";
      ctx.fillRect(train.x - cw / 2, cy0 - 13 / s, cw, 15 / s);
      ctx.fillStyle = "#ffe08a";
      ctx.fillText(cap, train.x, cy0);
    },
  };

  function isMobileLabel(cam) { return cam.w < 620; }

  // --- метро: линии + станции из внутреннего датасета v2 (SPEC V08 §6.2, ACCEPTANCE LAY03/LAY04) ---
  // data/layers/metro.json schema_version:2 — 6 линий (OSM route relations: номер/цвет/название,
  // geometry_kind=osm_route) + 71 станция + 15 пересадок (ETL docs/evidence/v07/transport/build_metro.py,
  // OSM nwfd-261201, ODbL; сверка metro.spb.ru — docs/evidence/v08/metro/metro-report.md).
  // P12 (V0.8): слой выключен по умолчанию, metro.json грузится лениво при ПЕРВОМ включении;
  // при выключенном слое — ноль отрисовки и ноль fetch. Тумблер — единый реестр «Слои карты»
  // (app.ui.addMapToggle / createMapToggles, состояние в hash layers=), как roads/rail/emias_sites.
  let metroOn = false;                 // состояние слоя (map toggle «metro»)
  let metroData = null;                // metro.json после первой загрузки
  let metroLoad = null;                // in-flight promise (двойной fetch исключён)
  let metroLines = [];                 // {routeId, number, name, color, geometryKind, pts[[x,y]…]}
  let metroStations = [];              // {name, line, color, transfer, transferLines, x, y}
  const metroStats = { segments: 0, lines: 0, stations: 0, transfers: 0 };
  const HEX = /^#[0-9a-fA-F]{6}$/;
  // LOD по cam.scale (px на world-км): LOW — только тонкие линии; HIGH — линии + станции + пересадки;
  // подписи метро — при s>=5 в n4rail-train (общий декластер, V07 §4).
  const METRO_HIGH_LOD_SCALE = 2.2;

  function buildMetro(mj) {
    metroLines = (mj.lines || [])
      .filter((ln) => Array.isArray(ln.geometry) && ln.geometry.length >= 2 &&
        (ln.service_status || "active") === "active")
      .map((ln) => ({
        routeId: String(ln.route_id || ""),
        number: String(ln.line_number || ""),
        name: String(ln.public_name || ""),
        color: HEX.test(String(ln.color_hex || "")) ? ln.color_hex : "#8f8fa8",
        geometryKind: String(ln.geometry_kind || ""),
        pts: ln.geometry.filter((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => xy(p[0], p[1])),
      }))
      .filter((ln) => ln.pts.length >= 2);
    metroStations = (mj.stations || [])
      .filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat))
      .map((p) => {
        const [x, y] = xy(p.lon, p.lat);
        const tl = Array.isArray(p.transfer_lines) ? p.transfer_lines.filter(Boolean) : [];
        return {
          name: String(p.name || "без названия"),
          line: String(p.line || ""),
          color: HEX.test(String(p.line_color || "")) ? p.line_color : "#c07fd4",
          transfer: tl.length >= 2 || p.transfer === true,
          transferLines: tl,
          x, y,
        };
      });
  }

  function ensureMetroLoaded() {
    if (metroData) return Promise.resolve(true);
    if (!metroLoad) {
      metroLoad = fetch(new URL("../../../../data/layers/metro.json", import.meta.url))
        .then((r) => (r && r.ok ? r.json() : null))
        .then((mj) => {
          if (!mj) { metroLoad = null; return false; }
          metroData = mj;
          buildMetro(mj);
          return true;
        })
        .catch(() => { metroLoad = null; return false; }); // нет файла — метро молча не рисуем
    }
    return metroLoad;
  }

  // Линии рисуются ПОД станциями (z 116 < 118): тёмный «кант» + цвет route_hex, ширина постоянна
  // на экране (делим на cam.scale): LOW — 1.6 px, HIGH — 2.6 px.
  const metroLineOv = {
    id: "n4rail-metro-lines", z: 116, space: "world", hidden: true,
    draw(ctx, cam) {
      if (!metroData) { metroStats.segments = 0; metroStats.lines = 0; return; }
      const s = cam.scale;
      const lw = (s < METRO_HIGH_LOD_SCALE ? 1.6 : 2.6) / s;
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      let segs = 0, drawn = 0;
      for (const ln of metroLines) {
        ctx.beginPath();
        ctx.moveTo(ln.pts[0][0], ln.pts[0][1]);
        for (let i = 1; i < ln.pts.length; i++) ctx.lineTo(ln.pts[i][0], ln.pts[i][1]);
        ctx.strokeStyle = "rgba(8,10,14,.55)";
        ctx.lineWidth = lw + 1.6 / s;
        ctx.stroke();
        ctx.strokeStyle = ln.color;
        ctx.lineWidth = lw;
        ctx.stroke();
        segs += ln.pts.length - 1;
        drawn++;
      }
      metroStats.segments = segs;
      metroStats.lines = drawn;
    },
  };

  const metroOv = {
    id: "n4rail-metro", z: 118, space: "world", hidden: true,
    draw(ctx, cam) {
      const s = cam.scale;
      // LOW LOD — станции не рисуем (тонкая линия остаётся в n4rail-metro-lines).
      if (!metroData || s < METRO_HIGH_LOD_SCALE) { metroStats.stations = 0; metroStats.transfers = 0; return; }
      const r = dotR(cam) * 0.9;
      let n = 0, tr = 0;
      for (const st of metroStations) {
        ctx.beginPath();
        ctx.arc(st.x, st.y, r * 1.7, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(8,10,14,.7)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(st.x, st.y, r * (st.transfer ? 1.35 : 1), 0, Math.PI * 2);
        ctx.fillStyle = st.color; // цвет СВОЕЙ линии (LAY03: не приписывать всем один цвет)
        ctx.fill();
        if (st.transfer) {
          // пересадка (transfer_lines>=2) — визуально выделенная точка: белое кольцо
          ctx.beginPath();
          ctx.arc(st.x, st.y, r * 1.7, 0, Math.PI * 2);
          ctx.strokeStyle = "#f5f2e8";
          ctx.lineWidth = Math.max(1.2 / s, r * 0.32);
          ctx.stroke();
          tr++;
        }
        n++;
      }
      // V07 §4: подписи метро рисуются в n4rail-train (общий декластер с пригородными,
      // у пригородных приоритет выше; линза «Без подписей» гасит их там же, точки остаются).
      metroStats.stations = n;
      metroStats.transfers = tr;
    },
  };

  function setMetroEnabled(on) {
    on = !!on;
    if (on === metroOn) return;
    metroOn = on;
    metroLineOv.hidden = !on;
    metroOv.hidden = !on;
    if (!on) { metroStats.segments = 0; metroStats.lines = 0; metroStats.stations = 0; metroStats.transfers = 0; }
    app.requestDraw();
    // P12: fetch только при первом включении; кэш в памяти, при повторном включении — без сети.
    if (on) ensureMetroLoaded().then((ok) => { if (ok && metroOn) app.requestDraw(); });
  }

  app.registerOverlay(lineOv);
  app.registerOverlay(trainOv);
  app.registerOverlay(metroLineOv);
  app.registerOverlay(metroOv);

  // Тумблер в единый реестр «Слои карты» (createMapToggles) — тот же слой, что roads/rail/emias_sites;
  // состояние живёт в URL hash (layers=). Иного общего реестра слоёв в движке пока нет — см. отчёт
  // docs/evidence/v08/metro/render/report.md (точка интеграции единого менеджера слоёв — отдельный ADR).
  try {
    app.ui.addMapToggle({
      id: "metro", label: "Метро", icon: "🚇", default: false,
      title: "Линии и станции метрополитена (OSM route relations, ODbL; сверка metro.spb.ru). " +
             "Геометрия путей OSM (geometry_kind=osm_route), не условная схема. " +
             "Данные грузятся при первом включении.",
      get: () => metroOn,
      set: (v) => setMetroEnabled(v),
    });
  } catch (e) { console.info("n4rail: переключатель метро не зарегистрирован", e); }

  // --- dock card ----------------------------------------------------------------------------
  let cardStation = null;
  function closeCard() {
    cardStation = null;
    try { app.ui.undock("right"); } catch { /* the dock may already be gone */ }
  }
  function openCard(st) {
    cardStation = st;
    const el = app.ui.dock("right", { width: 380, label: "Железная дорога СПб — Рощино" });
    const fact = st.fact;
    const lastochkaBlock = fact
      ? `<div class="n4-msg"><span class="n4-msg-ic" aria-hidden="true">🚄</span><div>
           <div class="n4-msg-t">${esc(fact.title)} — сообщение «Ласточка»</div>
           <div class="n4-msg-b">${esc(fact.body)}</div>
           <div class="n4-quote">${esc(fact.quote)}</div>
         </div></div>`
      : `<div class="n4-msg n4-sub"><span class="n4-msg-ic" aria-hidden="true">🚆</span><div>
           <div class="n4-msg-t">Остановка пригородных поездов</div>
           <div class="n4-msg-b">В пресс-релизе ОКТЖД/СЗППК от 02.09.2016 остановка «Ласточек» на этой станции
             не указана — здесь останавливаются обычные пригородные электропоезда.</div>
         </div></div>`;
    el.innerHTML = `
      <div class="n4-card">
        <div class="n4-head">
          <div class="n4-kicker">Линия Санкт‑Петербург — Рощино · ${st.kind === "station" ? "станция" : "остановочный пункт"}</div>
          <h3 class="n4-name">${esc(st.name)}</h3>
        </div>
        <div class="n4-km">${fmtKm(st.km)} км от Финляндского вокзала <span class="n4-km-sep">·</span> OSM ${esc(st.osm)}</div>
        ${lastochkaBlock}
        <div class="n4-msg n4-sub"><span class="n4-msg-ic" aria-hidden="true">🕑</span><div>
          <div class="n4-msg-t">Актуальное сообщение — по источнику перевозчика</div>
          <div class="n4-msg-b">${esc(CURRENT_SRC.fact)}</div>
        </div></div>
        <div class="n4-src">Расстояние ${fmtKm(line.length)} км — расчёт по геометрии OSM; перевозчик:
          <a href="${CURRENT_SRC.url}" target="_blank" rel="noopener">${esc(CURRENT_SRC.who)}</a>
          (дата фиксации ${CURRENT_SRC.fixDate}).</div>
        <div class="n4-src">Источник: <a href="${RELEASE.url}" target="_blank" rel="noopener">${esc(RELEASE.who)}</a>, ${RELEASE.date}.
          Геометрия: ${esc(OSM_SRC)}.</div>
        <div class="n4-actions">
          <button type="button" class="n4-btn n4-show">Показать на карте</button>
          <button type="button" class="n4-btn" data-n4-close>Закрыть</button>
        </div>
      </div>`;
    el.querySelector("[data-n4-close]").addEventListener("click", () => { closeCard(); app.requestDraw(); });
    el.querySelector(".n4-show").addEventListener("click", () => {
      const s = Math.max(app.cam.scale, 6);
      app.flyTo(st.x, st.y, s, 650);
    });
    app.requestDraw();
  }

  app.on("mapclick", (ev) => {
    const st = hitStation(ev.x, ev.y);
    if (!st) {
      if (cardStation) { closeCard(); app.requestDraw(); }
      return false;
    }
    openCard(st);
    return true;
  });

  function hitStation(sx, sy) {
    let best = null, bestD = Infinity;
    for (const st of stations) {
      const [px, py] = app.cam.toScreen(st.x, st.y);
      const d = Math.hypot(px - sx, py - sy);
      if (d < 16 && d < bestD) { best = st; bestD = d; }
    }
    return best;
  }

  // --- the demo train -----------------------------------------------------------------------
  function trainAt(ms) {
    const L = line.length, span = 2 * L;
    let u = (ms * DEMO_SPEED) % span;
    if (u > L) u = span - u;
    return pointAt(line, u);
  }
  // Скрытая вкладка не должна потреблять ресурсы (SPEC_V07 §6): тик пропускается,
  // а при возврате lastFrame=0 исключает «прыжок» по накопленному времени.
  function motionReduced() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  document.addEventListener("visibilitychange", () => {
    if (!train.on) return;
    if (document.hidden) { clearTimeout(train.timer); train.timer = 0; train.lastFrame = 0; }
    else { train.lastFrame = 0; tickLoop(); }
  });
  function tickLoop() {
    if (!train.on || document.hidden) return;
    const now = performance.now();
    if (train.lastFrame) {
      const p = trainAt(train.t += now - train.lastFrame);
      train.x = p.x; train.y = p.y; train.heading = p.heading;
    }
    train.lastFrame = now;
    app.requestDraw();
    train.timer = setTimeout(tickLoop, 33);
  }
  function startDemo() {
    if (train.on) return;
    // Reduced motion (SPEC_V07 §6): без анимации — линия и станции остаются, поезд не движется.
    if (motionReduced()) {
      app.ui.toast("Включён режим уменьшенной анимации (reduced motion) — показана статичная линия без движения поезда");
      return;
    }
    train.on = true;
    train.lastFrame = 0;
    const b = line.pts[0], e = line.pts[line.pts.length - 1];
    app.fitBounds(Math.min(b[0], e[0]) - 8, Math.min(b[1], e[1]) - 6, Math.max(b[0], e[0]) + 8, Math.max(b[1], e[1]) + 6, { ms: 750 });
    app.ui.toast("«Ласточка»: демонстрационная анимация по линии, не расписание");
    tickLoop();
  }
  function stopDemo() {
    train.on = false;
    clearTimeout(train.timer);
    train.t = 0;
    const p = pointAt(line, 0);
    train.x = p.x; train.y = p.y; train.heading = p.heading;
    app.requestDraw();
  }
  app.ui.addTopButton({
    id: "n4-demo", icon: "t-rail", label: "Ласточка",
    title: "Демонстрационная анимация «Ласточки» по линии СПб — Рощино (не расписание)",
    onClick: () => (train.on ? stopDemo() : startDemo()),
  });

  // For acceptance and the console: what is on the map, and deterministic hooks.
  app.n4rail = {
    line, stations, train,
    overlays: [lineOv.id, trainOv.id, metroLineOv.id, metroOv.id],
    get metroCount() { return metroStations.length; },
    metro: {
      get enabled() { return metroOn; },
      get loaded() { return !!metroData; },
      get lines() { return metroLines; },
      get stations() { return metroStations; },
      stats: metroStats,
      highLodScale: METRO_HIGH_LOD_SCALE,
      setEnabled: (v) => setMetroEnabled(v),
    },
    release: RELEASE,
    hitStation,
    openStationCard: (name) => {
      const st = stations.find((s) => s.name === name);
      if (st) openCard(st);
      return !!st;
    },
    startDemo, stopDemo,
    // acceptance/test hooks: units and behaviour flags (SPEC_V07 §6: DEMO_SPEED = км/мс)
    demoSpeedKms: DEMO_SPEED,
    motionReduced,
    // step the train to a given elapsed-ms of demo time (acceptance: two frames must differ)
    stepDemoTo: (ms) => { const p = trainAt(ms); train.x = p.x; train.y = p.y; train.heading = p.heading; app.requestDraw(); return { x: p.x, y: p.y }; },
    closeCard,
  };
}
