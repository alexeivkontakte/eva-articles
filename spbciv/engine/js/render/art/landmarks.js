// v07 (V07-04b, SPEC_V07 §2.1): архитектурные доминанты Петербурга — СПРАЙТЫ, РИСУЕМЫЕ КОДОМ Canvas 2D.
// Собственный художественный код: закрытые ассеты не использованы. Точка привязки неизменна — спрайт стоит
// основанием в world-точке (lon/lat → км, проекция gen-world v3), художественное увеличение только вверх.
// Псевдообъём «свет сверху-север»: верхние/северные грани светлее, тень уходит на юг (вниз по экрану).
// Данные: v04/data/layers/landmarks.json (кураторский список, координаты из публичных источников).
// Рендер-контракт: drawLandmarks(ctx, items, Rpx, s) вызывается из render/map.js на шаге Z.LANDMARKS
// (после плитки городов, до тумана/ресурсов/подписей); все размеры в CSS-пикселях, world-единицы = px/s.
// Декли́ттер детерминирован: порядок по rank, далее по id; дальние зумы режут нижние rank'ы.

const INK = "rgba(26,17,8,.92)";
const GOLD = "#ecc85c";
const GOLD_D = "#a87d22";
const WALL = "#efe0c2";
const WALL_D = "#c9b593";
const ROOF = "#4f7a63";
const ROOF_D = "#33564a";

/**
 * items: [{id, type, x, y, rank, ...}] — x/y уже world-км.
 * Возвращает число спрайтов, реально нарисованных за проход (хук приёмки).
 */
export function drawLandmarks(ctx, items, Rpx, s, o = {}) {
  if (!items || !items.length || Rpx < 2.2) return 0;
  const u = Math.max(0.55, Math.min(1.2, Rpx / 26)); // масштаб «читаемости» спрайта
  const minGap = Math.max(20, 26 * u); // пиксели между соседними доминантами
  const sorted = [...items].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || (a.id < b.id ? -1 : 1));
  const placed = [];
  const P = (v) => v / s; // css px → world-км
  let drawn = 0;
  for (const it of sorted) {
    // верхнего ранга меньше не становится: при тесноте падают поздние rank
    let clash = false;
    for (const p of placed) {
      const dx = (p.x - it.x) * s, dy = (p.y - it.y) * s;
      if (dx * dx + dy * dy < minGap * minGap) { clash = true; break; }
    }
    const f = TYPES[it.type];
    if (!f) continue;
    ctx.save();
    ctx.translate(it.x, it.y);
    if (clash) {
      // SPEC_V07 §2.1: точка привязки неизменна даже при нехватке места — в тесноте доминанта
      // рисуется минимальной золотой меткой ровно на своей world-точке (без смещения).
      pip(ctx, s, u);
      ctx.restore();
      drawn++;
      continue;
    }
    f(ctx, P, u, it);
    ctx.restore();
    placed.push(it);
    drawn++;
    if (o.RpxMinForLabels != null && Rpx >= o.RpxMinForLabels && typeof ctx.fillText === "function") {
      // подпись — только когда гексы уже крупные; не в «режиме без подписей» (решает вызывающий слой через opt)
    }
  }
  return drawn;
}

// --- примитивы (все координаты — км; P(px) переводит пиксели) --------------------------------------------------

function pip(ctx, s, u) {
  const r = Math.max(1.2, 2.4 * u) / s;
  ctx.beginPath();
  ctx.arc(0, -r, r, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(0.5 / s, r * 0.35);
  ctx.stroke();
}
function ground(ctx, P, w, d) {
  ctx.beginPath();
  ctx.ellipse(0, P(1.2), P(w) / 2, P(d) / 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(8,10,20,.30)";
  ctx.fill();
}
function box(ctx, P, cx, top, w, h, front, side) {
  // северная (верхняя) грань светлее, южная — тень; левый верх y = top (отрицательный)
  ctx.fillStyle = front;
  ctx.fillRect(cx - P(w / 2), top, P(w), P(h));
  if (side) {
    ctx.fillStyle = side;
    ctx.fillRect(cx + P(w / 2) - P(w * 0.18), top, P(w * 0.18), P(h));
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(P(0.7), P(0.8));
  ctx.strokeRect(cx - P(w / 2), top, P(w), P(h));
}
function dome(ctx, P, cx, cy, r, c1, c2) {
  ctx.beginPath();
  ctx.arc(cx, cy, P(r), Math.PI, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(cx, cy - P(r), cx, cy);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(P(0.7), P(0.8));
  ctx.stroke();
}
function onion(ctx, P, cx, cy, r, c1, c2) {
  ctx.beginPath();
  ctx.moveTo(cx - P(r), cy);
  ctx.bezierCurveTo(cx - P(r * 1.35), cy - P(r * 0.9), cx - P(r * 0.25), cy - P(r * 1.15), cx, cy - P(r * 1.7));
  ctx.bezierCurveTo(cx + P(r * 0.25), cy - P(r * 1.15), cx + P(r * 1.35), cy - P(r * 0.9), cx + P(r), cy);
  ctx.closePath();
  const g = ctx.createLinearGradient(cx, cy - P(r * 1.7), cx, cy);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(P(0.6), P(0.7));
  ctx.stroke();
}
function spike(ctx, P, cx, cyTop, h, c = GOLD, w = 1.1) {
  ctx.beginPath();
  ctx.moveTo(cx - P(w), cyTop);
  ctx.lineTo(cx, cyTop - P(h));
  ctx.lineTo(cx + P(w), cyTop);
  ctx.closePath();
  ctx.fillStyle = c;
  ctx.fill();
}
function cross(ctx, P, cx, cy, r = 2.6) {
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = Math.max(P(0.8), P(1));
  ctx.beginPath();
  ctx.moveTo(cx, cy - P(r));
  ctx.lineTo(cx, cy + P(r * 0.6));
  ctx.moveTo(cx - P(r * 0.55), cy - P(r * 0.35));
  ctx.lineTo(cx + P(r * 0.55), cy - P(r * 0.35));
  ctx.stroke();
}
function windows(ctx, P, cx, top, w, h, cols, rows, col = "rgba(70,48,24,.5)") {
  ctx.fillStyle = col;
  const gx = P(w) / (cols * 2), gy = P(h) / (rows * 2);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      ctx.fillRect(cx - P(w / 2) + gx + i * 2 * gx - gx * 0.45, top + gy + j * 2 * gy, gx * 0.9, gy * 0.9);
    }
  }
}

// --- типы спрайтов (все рисуют от общего основания (0,0) вверх) -------------------------------------------------

const TYPES = {
  // Петропавловский собор: барочный объём + шпиль с позолотой
  "spire-gilt": (ctx, P, u) => {
    const h = 30 * u;
    ground(ctx, P, 22 * u, 7 * u);
    box(ctx, P, 0, -P(9 * u), 20 * u, 9 * u, WALL, WALL_D);
    windows(ctx, P, 0, -P(9 * u), 20 * u, 9 * u, 6, 2);
    box(ctx, P, 0, -P(15 * u), 7 * u, 6 * u, WALL, WALL_D);
    dome(ctx, P, 0, -P(15 * u), 3.6 * u, GOLD, GOLD_D);
    spike(ctx, P, 0, -P(17.4 * u), h - 17.4 * u, GOLD, Math.max(1, 1.2 * u));
    cross(ctx, P, 0, -P(h) - P(2), 2.4 * u);
  },
  // Исаакиевский собор: золотой купол на колоннаде, ангельский крест
  "gold-dome": (ctx, P, u) => {
    const h = 26 * u;
    ground(ctx, P, 24 * u, 8 * u);
    box(ctx, P, 0, -P(8 * u), 22 * u, 8 * u, WALL, WALL_D);
    windows(ctx, P, 0, -P(8 * u), 22 * u, 8 * u, 7, 2);
    box(ctx, P, 0, -P(13 * u), 11 * u, 5 * u, "#e8d7b4", "#c4ae87");
    dome(ctx, P, 0, -P(13 * u), 5.6 * u, GOLD, GOLD_D);
    spike(ctx, P, 0, -P(18.4 * u), h - 18.4 * u + P(0), GOLD, 0.9);
    cross(ctx, P, 0, -P(h) - P(1.8), 2.2 * u);
  },
  // Зимний дворец / Эрмитаж: длинный охристый корпус, зелёная кровля, белые карнизы
  "palace-green": (ctx, P, u) => {
    ground(ctx, P, 34 * u, 8 * u);
    box(ctx, P, 0, -P(7.5 * u), 32 * u, 7.5 * u, "#e5a95e", "#c78a45");
    ctx.fillStyle = ROOF;
    ctx.fillRect(-P(16 * u), -P(9.4 * u), P(32 * u), P(2 * u));
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(P(0.6), P(0.7));
    ctx.strokeRect(-P(16 * u), -P(9.4 * u), P(32 * u), P(2 * u));
    windows(ctx, P, 0, -P(7 * u), 30 * u, 5 * u, 11, 2, "rgba(120,54,30,.55)");
    box(ctx, P, 0, -P(12.5 * u), 6 * u, 3.2 * u, "#e8b268", "#c78a45");
    ctx.fillStyle = ROOF_D;
    ctx.fillRect(-P(3 * u), -P(14 * u), P(6 * u), P(1.6 * u));
  },
  // Спас на Крови: «огненная свеча» — пёстрые луковичные купола над террасой
  "fiery-marker": (ctx, P, u) => {
    ground(ctx, P, 22 * u, 7 * u);
    box(ctx, P, 0, -P(7 * u), 18 * u, 7 * u, "#d8b26a", "#b98f4a");
    windows(ctx, P, 0, -P(7 * u), 18 * u, 7 * u, 5, 2);
    onion(ctx, P, 0, -P(13 * u), 4.4 * u, "#e05f3a", "#7c2f66");
    onion(ctx, P, -P(6.5 * u), -P(9.5 * u), 2.6 * u, "#3f7f5f", "#1f4d3a");
    onion(ctx, P, P(6.5 * u), -P(9.5 * u), 2.6 * u, "#3f7f5f", "#1f4d3a");
    spike(ctx, P, 0, -P(19.6 * u), 3.6 * u, GOLD, 0.8);
    cross(ctx, P, 0, -P(24 * u), 1.8 * u);
    // «огненная свеча» — тёплое свечение метки у основания
    const g = ctx.createRadialGradient(0, -P(4), 0, 0, -P(4), P(13));
    g.addColorStop(0, "rgba(255,190,90,.28)");
    g.addColorStop(1, "rgba(255,190,90,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -P(4), P(13), 0, Math.PI * 2);
    ctx.fill();
  },
  // Ростральные колонны: две багряные колонны с рострами и языками огня
  "rostral-columns": (ctx, P, u) => {
    ground(ctx, P, 20 * u, 7 * u);
    for (const sx of [-1, 1]) {
      const cx = sx * P(5.5 * u), H = 16 * u;
      ctx.fillStyle = "#8d2f24";
      ctx.fillRect(cx - P(1.7 * u), -P(H), P(3.4 * u), P(H));
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(P(0.6), P(0.7));
      ctx.strokeRect(cx - P(1.7 * u), -P(H), P(3.4 * u), P(H));
      ctx.strokeStyle = "#5d1c14";
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.arc(cx, -P(H * (0.2 + 0.24 * k)), P(2.6 * u), Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      spike(ctx, P, cx, -P(H), 3.2 * u, "#ffd75e", 1.1);
    }
  },
  // Лахта Центр: витая стеклянная игла-«парус», гранёная, светлая
  "sail-spire": (ctx, P, u) => {
    const h = 46 * u;
    ground(ctx, P, 16 * u, 6 * u);
    ctx.beginPath();
    ctx.moveTo(-P(4.6 * u), 0);
    ctx.quadraticCurveTo(-P(4.2 * u), -P(h * 0.55), -P(0.7), -P(h));
    ctx.lineTo(P(1.1), -P(h));
    ctx.quadraticCurveTo(P(4.8 * u), -P(h * 0.5), P(4.6 * u), 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(-P(4 * u), 0, P(4 * u), -P(h * 0.5));
    g.addColorStop(0, "#7fb2d9");
    g.addColorStop(0.55, "#d9ecf7");
    g.addColorStop(1, "#93b9d6");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(P(0.7), P(0.8));
    ctx.stroke();
    ctx.strokeStyle = "rgba(30,60,90,.5)";
    ctx.beginPath();
    ctx.moveTo(-P(2 * u), -P(h * 0.08));
    ctx.quadraticCurveTo(P(2.6 * u), -P(h * 0.5), P(0.2), -P(h * 0.96));
    ctx.stroke();
  },
  // Стадион на Крестовском: овальная чаша + арочный купол
  "arena-bowl": (ctx, P, u) => {
    ground(ctx, P, 30 * u, 9 * u);
    ctx.beginPath();
    ctx.ellipse(0, -P(3 * u), P(14 * u), P(5.5 * u), 0, Math.PI, 0);
    ctx.fillStyle = "#cfd6dd";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(P(0.7), P(0.8));
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -P(6 * u), P(9.5 * u), P(6.5 * u), 0, Math.PI, 0);
    const g = ctx.createLinearGradient(0, -P(12.5 * u), 0, -P(6 * u));
    g.addColorStop(0, "#eef3f6");
    g.addColorStop(1, "#aebac6");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.stroke();
  },
  // Кронштадтский Морской собор: один большой светлый купол, крест-якорь
  "naval-dome": (ctx, P, u) => {
    ground(ctx, P, 24 * u, 8 * u);
    box(ctx, P, 0, -P(8 * u), 20 * u, 8 * u, "#eee6d2", "#c6bda2");
    windows(ctx, P, 0, -P(8 * u), 20 * u, 8 * u, 6, 2);
    box(ctx, P, 0, -P(12 * u), 9 * u, 4 * u, "#e9dfc8", "#c0b69a");
    dome(ctx, P, 0, -P(12 * u), 5.2 * u, "#dfe6e2", "#9aa8a0");
    spike(ctx, P, 0, -P(17 * u), 4 * u, GOLD, 0.8);
    cross(ctx, P, 0, -P(22 * u), 2.2 * u);
  },
  // Смольный собор: голубые стены, пять белых куполов
  "blue-five-dome": (ctx, P, u) => {
    ground(ctx, P, 26 * u, 8 * u);
    box(ctx, P, 0, -P(8 * u), 20 * u, 8 * u, "#bcd3e8", "#93b3cf");
    windows(ctx, P, 0, -P(8 * u), 20 * u, 8 * u, 6, 2, "rgba(40,70,100,.5)");
    box(ctx, P, 0, -P(13 * u), 8 * u, 5 * u, "#c8dcef", "#9fbfd8");
    dome(ctx, P, 0, -P(13 * u), 4 * u, "#f2f5f8", "#b9c9d6");
    for (const sx of [-1, 1]) dome(ctx, P, sx * P(7.5 * u), -P(9.5 * u), 2.4 * u, "#f2f5f8", "#b9c9d6");
    dome(ctx, P, -P(4.5 * u), -P(14.5 * u), 1.9 * u, "#f2f5f8", "#b9c9d6");
    dome(ctx, P, P(4.5 * u), -P(14.5 * u), 1.9 * u, "#f2f5f8", "#b9c9d6");
    spike(ctx, P, 0, -P(16.8 * u), 3.4 * u, GOLD, 0.7);
  },
  // Кунсткамера: корпус с высокой башней-фонарём
  "kunstkamera-tower": (ctx, P, u) => {
    ground(ctx, P, 20 * u, 7 * u);
    box(ctx, P, 0, -P(6.5 * u), 17 * u, 6.5 * u, "#cfd8de", "#a9b6bf");
    windows(ctx, P, 0, -P(6.5 * u), 17 * u, 6.5 * u, 6, 2, "rgba(50,60,70,.5)");
    box(ctx, P, 0, -P(15 * u), 6 * u, 8.5 * u, "#dfe6ea", "#b3bfc6");
    dome(ctx, P, 0, -P(15 * u), 3.2 * u, "#8fa3ad", "#5f7580");
    spike(ctx, P, 0, -P(18 * u), 4 * u, GOLD, 0.8);
  },
  // Адмиралтейство: жёлтый корпус с башней и позолоченной иглой
  "admiralty-spire": (ctx, P, u) => {
    ground(ctx, P, 30 * u, 8 * u);
    box(ctx, P, 0, -P(6 * u), 28 * u, 6 * u, "#e8c96a", "#c4a447");
    ctx.fillStyle = ROOF;
    ctx.fillRect(-P(14 * u), -P(7.6 * u), P(28 * u), P(1.7 * u));
    box(ctx, P, 0, -P(12.5 * u), 7 * u, 6.5 * u, "#e8c96a", "#c4a447");
    dome(ctx, P, 0, -P(12.5 * u), 3 * u, GOLD_D, "#7c5a18");
    spike(ctx, P, 0, -P(14.6 * u), 15 * u, GOLD, 0.9);
    cross(ctx, P, 0, -P(30.5 * u), 1.7 * u);
  },
  // Александровская колонна: тёмный гранитный ствол, золотая капитель и ангел
  "alexander-column": (ctx, P, u) => {
    ground(ctx, P, 12 * u, 5 * u);
    ctx.fillStyle = "#4c4752";
    ctx.fillRect(-P(1.6 * u), -P(20 * u), P(3.2 * u), P(20 * u));
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(P(0.6), P(0.7));
    ctx.strokeRect(-P(1.6 * u), -P(20 * u), P(3.2 * u), P(20 * u));
    box(ctx, P, 0, -P(21.6 * u), 3.4 * u, 1.6 * u, GOLD, GOLD_D);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.ellipse(0, -P(23.4 * u), P(0.9 * u), P(1.9 * u), 0, 0, Math.PI * 2);
    ctx.fill();
  },
};

/** Хуки приёмки/теста: список типов спрайтов. */
export const LANDMARK_TYPES = Object.freeze(Object.keys(TYPES));

// --- данные (v04/data/layers/landmarks.json), загрузка один раз ---------------------------------------------------
// Проекция мира — та же, что у ext/n4rail и ext/water (web/tools/v04/gen-world.py, world.json v3):
//   x = (lon − 28.40) · KX, y = (60.30 − lat) · KY, KX = 111.32·cos(59.9°), KY = 111.32 (км).
const LON0 = 28.4, LAT0 = 60.3, KY = 111.32;
const KX = 111.32 * Math.cos((59.9 * Math.PI) / 180);

let dataPromise = null;

/**
 * Кураторский список доминант один раз; resolve — массив items с world-координатами x/y.
 * Хук приёмки: window.__landmarks = {loaded, count, ids}.
 */
export function loadLandmarks() {
  if (dataPromise) return dataPromise;
  dataPromise = fetch(new URL("../../../../data/layers/landmarks.json", import.meta.url))
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const items = (j?.landmarks || [])
        .filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat))
        .map((p) => ({ ...p, x: (p.lon - LON0) * KX, y: (LAT0 - p.lat) * KY }));
      if (typeof window !== "undefined") {
        window.__landmarks = { loaded: true, count: items.length, ids: items.map((p) => p.id) };
      }
      return items;
    })
    .catch(() => {
      if (typeof window !== "undefined") window.__landmarks = { loaded: false, count: 0, ids: [] };
      return [];
    });
  return dataPromise;
}
