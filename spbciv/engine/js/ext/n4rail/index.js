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
        "на участке Санкт-Петербург – Рощино, помимо ускоренных «Ласточек», ходят обычные пригородные "
        "электропоезда — актуальные номера и время рейсов публикует официальное расписание перевозчика; "
        "остановки и время конкретного современного рейса источником не опубликованы — "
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

  // --- метро: слой станций из внутреннего датасета (SPEC V07 A14) --------------------------
  // data/layers/metro.json — 73 станции (OSM nwfd-261201, ODbL, ETL docs/evidence/v07/transport/build_metro.py).
  // Route-relations линий в срезе нет → станции без линий (stations_only, см. метрику слоя).
  let metroStations = [];
  try {
    const mj = await fetch(new URL("../../../../data/layers/metro.json", import.meta.url)).then((r) => (r.ok ? r.json() : null));
    metroStations = (mj?.stations || [])
      .filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat))
      .map((p) => {
        const [x, y] = xy(p.lon, p.lat);
        return { name: String(p.name || "без названия"), line: String(p.line || ""), x, y };
      });
  } catch { /* нет файла — метро молча не рисуем */ }

  const metroOv = {
    id: "n4rail-metro", z: 118, space: "world", hidden: false,
    draw(ctx, cam) {
      const s = cam.scale;
      const r = dotR(cam) * 0.9;
      for (const st of metroStations) {
        ctx.beginPath();
        ctx.arc(st.x, st.y, r * 1.7, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(8,10,14,.7)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(st.x, st.y, r, 0, Math.PI * 2);
        ctx.fillStyle = "#c07fd4"; // фиолетовый — отличается от пригородных станций
        ctx.fill();
        // V07 §4: подписи метро переехали в n4rail-train (там общий декластер с пригородными,
        // у пригородных приоритет выше; линза «Без подписей» гасит их там же, точки остаются).
      }
    },
  };

  app.registerOverlay(lineOv);
  app.registerOverlay(trainOv);
  app.registerOverlay(metroOv);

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
    line, stations, train, overlays: [lineOv.id, trainOv.id, metroOv.id], metroCount: metroStations.length,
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
