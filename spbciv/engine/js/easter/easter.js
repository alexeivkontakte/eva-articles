// easter.js — изолированное расширение «Архив ССПК / Совет цифровизации» (доп. ТЗ V0.5).
// Не зависит от внутреннего API движка: own DOM + canvas, ничего не меняет в состоянии карты,
// данных, линзах и поиске. Локальная проверка игрового триггера; значение не хранится в
// localStorage, не отправляется по сети и не попадает в консоль/журналы (SPEC §3, §5, §6).
import { EASTER_SALT_B64, EASTER_CHECK_B64 } from "./easterConst.js";

const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC_MAP[c]);

// ---------- локальная проверка игрового триггера (без сети, без логов) ----------
function sha256js(bytes) {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const l = bytes.length, bl = l + 1 + ((56 - (l + 1) % 64) + 64) % 64 + 8, m = new Uint8Array(bl);
  m.set(bytes); m[l] = 0x80;
  new DataView(m.buffer).setUint32(bl - 4, (l * 8) >>> 0);
  new DataView(m.buffer).setUint32(bl - 8, Math.floor(l / 536870912));
  const w = new Uint32Array(64), ro = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;
  for (let i = 0; i < bl; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = new DataView(m.buffer).getUint32(i + t * 4);
    for (let t = 16; t < 64; t++) {
      const s0 = ro(w[t - 15], 7) ^ ro(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = ro(w[t - 2], 17) ^ ro(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = ro(e, 6) ^ ro(e, 11) ^ ro(e, 25), ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = ro(a, 2) ^ ro(a, 13) ^ ro(a, 22), maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32), dv = new DataView(out.buffer);
  H.forEach((x, j) => dv.setUint32(j * 4, x));
  return out;
}

const b64bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let _expectBytes = null;
async function expectedBytes() {
  if (_expectBytes) return _expectBytes;
  const salt = b64bytes(EASTER_SALT_B64), enc = b64bytes(EASTER_CHECK_B64);
  let mask;
  if (window.crypto && crypto.subtle) {
    try { mask = new Uint8Array(await crypto.subtle.digest("SHA-256", salt)); } catch (e) { mask = null; }
  }
  if (!mask) mask = sha256js(salt);
  _expectBytes = new Uint8Array(enc.length);
  for (let i = 0; i < enc.length; i++) _expectBytes[i] = enc[i] ^ mask[i % mask.length];
  return _expectBytes;
}
async function verifyInput(raw) {
  const v = String(raw == null ? "" : raw).replace(/^[\s\uFEFF]+|[\s\uFEFF]+$/g, "");
  if (!v) return false; // пустой ввод — только «Доступ закрыт»
  try {
    const exp = await expectedBytes();
    const got = new TextEncoder().encode(v);
    if (got.length !== exp.length) return false;
    let diff = 0;
    for (let i = 0; i < got.length; i++) diff |= got[i] ^ exp[i];
    return diff === 0;
  } catch (e) { return false; } // при любой ошибке считаем ввод неверным; журнал не ведём
}

// ---------- игровая модель: гекс-арена «Цитадель данных» (вымышленная) ----------
const COLS = 7, ROWS = 6;
const OFF = (() => { const o = []; for (let q = 0; q < COLS; q++) { o[q] = []; for (let r = 0; r < ROWS; r++) o[q][r] = (q & 1) ? ((2 * r + q) / 2) : (r + q / 2); } return o; })();
const inArena = (q, r) => q >= 0 && q < COLS && r >= 0 && r < ROWS;
function neighbors(q, r) {
  const p = q & 1, out = [];
  const cand = [[q + 1, r - (1 - p)], [q + 1, r + p], [q, r + 1], [q - 1, r + p], [q - 1, r - (1 - p)], [q, r - 1]];
  for (const [a, b] of cand) if (inArena(a, b)) out.push([a, b]);
  return out;
}
function isAdjacent(a, b) { return neighbors(a[0], a[1]).some(([q, r]) => q === b[0] && r === b[1]); }
const START = [1, 4];
const GATE = [5, 2];
const CITADEL = [[6, 1], [6, 2], [6, 3]];
const isGate = (q, r) => q === GATE[0] && r === GATE[1];
const isCitadel = (q, r) => CITADEL.some(([a, b]) => a === q && b === r);

const UNITS = [
  { id: "phalanx", name: "Фаланга", icon: "M12 5l7 4-2 2-2-2v10H9V9L7 11 5 9l7-4z" },
  { id: "engineer", name: "Инженер", icon: "M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2-2 2.3-2.3z" },
  { id: "cartographer", name: "Картограф", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 3.5L9 13h6l-3-6.5z" },
  { id: "analyst", name: "Аналитик", icon: "M5 20V9h3v11H5zm5.5 0V4h3v16h-3zM16 20v-7h3v7h-3z" },
  { id: "archivist", name: "Архивариус", icon: "M5 4h14v3H5V4zm-1 5h16v11H4V9zm4 3v5h8v-5H8z" },
  { id: "keeper", name: "Хранитель данных", icon: "M4 6c0-2 16-2 16 0v12c0 2-16 2-16 0V6zm0 4c0 2 16 2 16 0M4 12c0 2 16 2 16 0" },
  { id: "envoy", name: "Посланник", icon: "M3 12l18-7-5 16-4-6-4 3v-4l10-7L3 12z" },
  { id: "explorer", name: "Исследователь", icon: "M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3z" },
  { id: "chronicler", name: "Летописец", icon: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 4h10M9 10h6m-6 4h6" },
  { id: "master", name: "Мастер интеграций", icon: "M6 4v6a6 6 0 0 0 12 0V4M4 20h6m4 0h6m-8 0v-4" },
];

const SAVE_KEY = "spbciv.easter.v1";
const RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

let topBtn = null;
let state = "locked";           // locked | code_dialog | unit_picker | arena_active | completed
let lastFocus = null;
let activeUnit = null;          // {type,q,r}
let selected = false;
let completed = false;
let pickedUnit = null;
let selectedCell = null;
let anim = null;                // {from,to,t0}
let rafId = 0, rafStart = 0;
let denyTimer = 0;
const subs = [];
function on(el, ev, fn, opts) { el.addEventListener(ev, fn, opts); subs.push([el, ev, fn, opts]); }
function clearSubs() { while (subs.length) { const [el, ev, fn, o] = subs.pop(); el.removeEventListener(ev, fn, o); } }

const shieldSvg = `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" focusable="false">
  <defs><clipPath id="ee-clip-${"p"}"><path d="M12 2.2l7.8 2.8v6.2c0 4.9-3.2 8.6-7.8 10.4C7.4 19.8 4.2 16.1 4.2 11.2V5L12 2.2z"/></clipPath></defs>
  <path d="M12 2.2l7.8 2.8v6.2c0 4.9-3.2 8.6-7.8 10.4C7.4 19.8 4.2 16.1 4.2 11.2V5L12 2.2z" fill="#1b2c47" stroke="#c9a45c" stroke-width="1.4"/>
  <g clip-path="url(#ee-clip-p)"><path d="M12 7.2l1.5 3.3 3.5.4-2.7 2.5.8 3.6-3.1-1.9-3.1 1.9.8-3.6-2.7-2.5 3.5-.4L12 7.2z" fill="#f2e3bd" opacity=".95"/></g>
  <path d="M8.5 5.2h7" stroke="#ecd08e" stroke-width="1" opacity=".8"/>
</svg>`;

// «Инъекция только статических строк этого модуля (static literals + свои константы UNITS);
//  пользовательский ввод никогда не попадает в HTML — только сравнивается в памяти.» — safe innerHTML.
function overlayHTML() {
  return `
<div id="ee-info" class="ee-overlay" hidden>
  <div class="ee-modal ee-modal-wide" role="dialog" aria-modal="true" aria-label="ЕМИАС и больницы — организации цифровизации">
    <button class="ee-close" data-ee-close aria-label="Закрыть">✕</button>
    <p class="ee-kind">ЕМИАС и больницы</p>
    <h2 class="ee-title">Организации цифровизации</h2>
    <div class="ee-cards">
      <div class="ee-card">
        <div class="ee-card-head"><div class="ee-card-name">СПб ГКУ «ССПК»</div><div class="ee-emblem" id="ee-emblem-btn" title="" tabindex="0" role="button" aria-label="Эмблема">${shieldSvg}</div></div>
        <p class="ee-card-type">Государственное казённое учреждение Санкт‑Петербурга</p>
        <dl class="ee-rows">
          <dt>Профиль</dt><dd>реализация информационных проектов городского управления и обеспечение информационной безопасности города</dd>
          <dt>Роль в разделе</dt><dd>информационный объект категории «Организации цифровизации»</dd>
          <dt>Адрес и координаты</dt><dd>не приводятся (проверяемый общедоступный источник не подтверждён)</dd>
        </dl>
      </div>
      <div class="ee-card">
        <div class="ee-card-name">МИАЦ Санкт‑Петербурга</div>
        <p class="ee-card-type">Государственное учреждение здравоохранения Санкт‑Петербурга</p>
        <dl class="ee-rows">
          <dt>Профиль</dt><dd>медицинский информационно‑аналитическое обеспечение систем здравоохранения города</dd>
          <dt>Роль в разделе</dt><dd>информационный объект категории «Организации цифровизации»</dd>
          <dt>Адрес и координаты</dt><dd>не приводятся (проверяемый общедоступный источник не подтверждён)</dd>
        </dl>
      </div>
    </div>
    <p class="ee-note">Карточки — справочная информация об организациях цифровизации. Они не входят в число больниц и не участвуют в статистике внедрения ЕМИАС.</p>
  </div>
</div>

<div id="ee-arch" class="ee-overlay" hidden>
  <div class="ee-modal ee-modal-arch" role="dialog" aria-modal="true" aria-label="Архив ССПК">
    <button class="ee-close" data-ee-close aria-label="Закрыть">✕</button>
    <div class="ee-emblem ee-emblem-big">${shieldSvg}</div>
    <h2 class="ee-title">Архив ССПК</h2>
    <input id="ee-code" class="ee-input" type="text" role="textbox" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" inputmode="text" aria-label="Код доступа">
    <button id="ee-open" class="ee-btn">Открыть архив</button>
    <p id="ee-deny" class="ee-deny" hidden aria-live="assertive">Доступ закрыт</p>
  </div>
</div>

<div id="ee-picker" class="ee-overlay" hidden>
  <div class="ee-modal ee-modal-wide" role="dialog" aria-modal="true" aria-label="Совет цифровизации">
    <button class="ee-close" data-ee-close aria-label="Закрыть">✕</button>
    <h2 class="ee-title">Совет цифровизации</h2>
    <div class="ee-units" id="ee-units" role="radiogroup" aria-label="Выбор юнита"></div>
    <button id="ee-place" class="ee-btn" disabled>Разместить юнит</button>
  </div>
</div>

<div id="ee-arena" class="ee-overlay" hidden>
  <div class="ee-modal ee-modal-wide ee-modal-arena" role="dialog" aria-modal="true" aria-label="Игровая арена «Цитадель данных»">
    <h2 class="ee-title">Цитадель данных</h2>
    <div class="ee-arena-wrap">
      <canvas id="ee-canvas" aria-label="Гексагональная игровая арена «Цитадель данных»" role="img" tabindex="0"></canvas>
      <div class="ee-side">
        <div id="ee-receipt" class="ee-receipt" hidden>
          <div class="ee-seal" aria-hidden="true">${shieldSvg}</div>
          <p class="ee-receipt-t">Интеграция согласована</p>
          <p class="ee-receipt-s">Согласовано. Следующая заявка</p>
        </div>
        <button id="ee-trial" class="ee-btn" hidden>Согласовать интеграцию</button>
        <button id="ee-pick2" class="ee-btn ee-btn-ghost">Сменить юнит</button>
        <button id="ee-reset" class="ee-btn ee-btn-ghost">Сбросить пасхалку</button>
        <button id="ee-back" class="ee-btn ee-btn-ghost">Вернуться к карте</button>
      </div>
    </div>
    <p class="ee-hintline">Нажмите на юнита, затем на подсвеченную соседнюю клетку.</p>
  </div>
</div>

<div id="ee-deco" class="ee-deco" hidden aria-hidden="true">${shieldSvg}<span>Режим активирован</span></div>`;
}

let els = {};
function buildDom() {
  if (document.getElementById("ee-info")) return;
  const host = document.createElement("div");
  host.innerHTML = overlayHTML();
  while (host.firstChild) document.body.appendChild(host.firstChild);
  els = {
    info: document.getElementById("ee-info"),
    arch: document.getElementById("ee-arch"),
    picker: document.getElementById("ee-picker"),
    arena: document.getElementById("ee-arena"),
    emblemBtn: document.getElementById("ee-emblem-btn"),
    code: document.getElementById("ee-code"),
    open: document.getElementById("ee-open"),
    deny: document.getElementById("ee-deny"),
    units: document.getElementById("ee-units"),
    place: document.getElementById("ee-place"),
    canvas: document.getElementById("ee-canvas"),
    trial: document.getElementById("ee-trial"),
    receipt: document.getElementById("ee-receipt"),
    pick2: document.getElementById("ee-pick2"),
    reset: document.getElementById("ee-reset"),
    back: document.getElementById("ee-back"),
    deco: document.getElementById("ee-deco"),
  };
  const tb = document.querySelector(".tb-buttons");
  if (tb) {
    topBtn = document.createElement("button");
    topBtn.id = "ee-dig-btn";
    topBtn.className = "btn";
    topBtn.type = "button";
    topBtn.textContent = "Цифровизация";
    topBtn.title = "Организации цифровизации Санкт‑Петербурга";
    tb.insertBefore(topBtn, tb.firstChild);
    on(topBtn, "click", () => openModal(els.info, "info"));
  }
  // карточки/эмблема — делегирование внутри инфо-окна (обработчик вешается один раз)
  on(els.info.querySelector(".ee-cards"), "click", (ev) => {
    const t = ev.target.closest("[data-ee-close]"); if (t) { closeModal(); return; }
    if (ev.target.closest("#ee-emblem-btn")) openArchive();
  });
  // архив
  on(els.open, "click", tryOpen);
  on(els.code, "keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); tryOpen(); } });
  on(els.code, "input", hideDeny);
  // совет
  renderUnits();
  on(els.units, "click", (ev) => {
    const b = ev.target.closest("[data-unit]"); if (!b) return;
    pickedUnit = b.getAttribute("data-unit");
    els.units.querySelectorAll("[data-unit]").forEach((x) => {
      const sel = x === b;
      x.classList.toggle("ee-sel", sel);
      x.setAttribute("aria-checked", sel ? "true" : "false");
    });
    els.place.disabled = false;
  });
  on(els.place, "click", placeUnit);
  // арена
  on(els.canvas, "click", arenaClick);
  on(els.trial, "click", () => doTrial());
  on(els.pick2, "click", () => { closeModal(); openModal(els.picker, "unit_picker"); });
  on(els.reset, "click", resetAll);
  on(els.back, "click", () => { closeModal(); resumeMap(); });
  // закрытие оверлеев: крестик и клик по фону (для модалок)
  ["ee-info", "ee-arch", "ee-picker"].forEach((id) => {
    const ov = document.getElementById(id);
    on(ov, "click", (ev) => {
      if (ev.target === ov || ev.target.closest("[data-ee-close]")) closeModal();
    });
  });
  // Escape — глобально, снимается при деактивации режима
  on(document, "keydown", onKey);
  attachMapGuards();
}

function onKey(ev) {
  const ov = visibleOverlay();
  if (!ov) return;
  if (ev.key === "Escape") { ev.preventDefault(); closeModal(); }
}

function visibleOverlay() {
  for (const id of ["ee-info", "ee-arch", "ee-picker", "ee-arena"]) {
    const el = document.getElementById(id);
    if (el && !el.hidden) return el;
  }
  return null;
}

let mapGuard = { off: [] };
function attachMapGuards() {
  const cv = document.getElementById("map");
  if (!cv || !window.__app || !window.__app.on) return; // движок ещё не готов — не критично
  mapGuard.cv = cv;
  mapGuard.stop = (ev) => { ev.stopImmediatePropagation(); };
}
function guardsOn() {
  if (!mapGuard.cv || mapGuard.on) return;
  ["pointerdown", "pointermove", "wheel", "keydown"].forEach((ev) => {
    mapGuard.cv.addEventListener(ev, mapGuard.stop, true);
    mapGuard.off.push([ev]);
  });
  mapGuard.on = true;
}
function guardsOff() {
  if (!mapGuard.cv || !mapGuard.on) return;
  mapGuard.off.forEach(([ev]) => mapGuard.cv.removeEventListener(ev, mapGuard.stop, true));
  mapGuard.off = []; mapGuard.on = false;
}
function resumeMap() {
  // возврат к обычной карте: прежнее состояние линз/камеры не менялось; возвращаем фокус/курсор
  guardsOff();
  const a = els.canvas;
  if (a) { try { a.blur(); } catch (e) { /* noop */ } }
  try { if (window.__app && window.__app.ui) { /* no-op: движок сам держит фокус карты */ } } catch (e) { /* noop */ }
}

function openModal(el, s) {
  lastFocus = document.activeElement;
  el.hidden = false;
  state = s || state;
  if (el === els.arch) {
    hideDeny();
    els.code.value = "";
    setTimeout(() => els.code.focus(), 0);
  }
  if (el === els.picker) {
    const first = els.units.querySelector("[data-unit]");
    if (first) setTimeout(() => first.focus(), 0);
  }
  if (el === els.arena) { guardsOn(); startRaf(); drawArena(); }
}
function openArchive() {
  // из инфо-окна (или с карты) открываем архив; прежнее видимое окно скрываем,
  // фокус после закрытия вернётся на эмблему (последний фокус берётся в openModal)
  const ov = visibleOverlay();
  if (ov) ov.hidden = true;
  openModal(els.arch, "code_dialog");
}
function closeModal() {
  const ov = visibleOverlay();
  if (!ov) return;
  ov.hidden = true;
  if (ov === els.info) state = activeUnit ? "arena_active" : "locked";
  if (ov === els.arch) state = activeUnit ? "arena_active" : "locked";
  if (ov === els.picker) state = activeUnit ? "arena_active" : "locked";
  if (ov === els.arena) { stopRaf(); guardsOff(); }
  if (lastFocus && document.contains(lastFocus)) { try { lastFocus.focus(); } catch (e) { /* noop */ } }
  lastFocus = null;
  if (!visibleOverlay() && !activeUnit) state = "locked";
}

function hideDeny() {
  if (denyTimer) { clearTimeout(denyTimer); denyTimer = 0; }
  els.deny.hidden = true;
}
function showDeny() {
  els.deny.hidden = false;
  denyTimer = setTimeout(() => { els.deny.hidden = true; denyTimer = 0; }, 1800);
}

async function tryOpen() {
  hideDeny();
  const ok = await verifyInput(els.code.value);
  if (ok) {
    els.code.value = ""; // значение нигде не хранится
    els.arch.hidden = true;
    els.picker.hidden = false;
    state = "unit_picker";
  } else {
    showDeny(); // неверный ввод ничего в игре не меняет
  }
}

function renderUnits() {
  els.units.innerHTML = UNITS.map((u) =>
    `<button type="button" class="ee-unit" data-unit="${u.id}" role="radio" aria-checked="false">
       <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${u.icon}"/></svg>
       <span>${esc(u.name)}</span>
     </button>`).join("");
}

function placeUnit() {
  if (!pickedUnit) return;
  activeUnit = { type: pickedUnit, q: START[0], r: START[1] }; // ровно один активный юнит; повторный выбор заменяет
  selected = true;
  completed = false;
  anim = null;
  save();
  els.picker.hidden = true;
  state = "arena_active";
  openModal(els.arena, "arena_active");
  syncDeco();
}

// ---------- арена: отрисовка и движение ----------
function fitCanvas() {
  const cv = els.canvas;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = Math.min(cv.parentElement.clientWidth || 640, 640);
  const size = hexSize(cssW);
  cv.style.width = arenaW(size) + "px";
  cv.style.height = arenaH(size) + "px";
  cv.width = Math.round(arenaW(size) * dpr);
  cv.height = Math.round(arenaH(size) * dpr);
  els._size = size; els._dpr = dpr;
}
function hexSize(cssW) { return Math.max(18, Math.min(34, Math.floor((cssW - 60) / (Math.sqrt(3) * (COLS + 0.5))))); }
function arenaW(s) { return Math.round(Math.sqrt(3) * s * (COLS + 0.5) + 24); }
function arenaH(s) { return Math.round(s * ((ROWS - 1) * 1.5 + 2) + 24); }
function centerUnusedGuard() {}
// читаемая версия центра гекса (offset-строки):
function hexCenterXY(q, r, s) {
  return { x: 12 + Math.sqrt(3) * s * (q + 0.5 * (r & 1)) + (Math.sqrt(3) * s) / 2, y: 12 + s * (1.5 * r) + s };
}
function hexPath(ctx, cx, cy, s) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 180 * (60 * i - 30);
    const x = cx + s * Math.cos(a), y = cy + s * Math.sin(a);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
function unitIcon(id) { const u = UNITS.find((x) => x.id === id) || UNITS[0]; return u.icon; }
function drawArena() {
  const cv = els.canvas; if (!cv || els.arena.hidden) return;
  if (!els._size || cv.clientWidth) fitCanvas();
  const s = els._size, ctx = cv.getContext("2d");
  ctx.setTransform(els._dpr, 0, 0, els._dpr, 0, 0);
  ctx.clearRect(0, 0, arenaW(s), arenaH(s));
  const reach = activeUnit && selected && !anim ? neighbors(activeUnit.q, activeUnit.r) : [];
  for (let r = 0; r < ROWS; r++) {
    for (let q = 0; q < COLS; q++) {
      const c = hexCenterXY(q, r, s);
      hexPath(ctx, c.x, c.y, s - 1.5);
      let fill = "#16222f";
      if (isCitadel(q, r)) fill = "#2a2f45";
      else if (isGate(q, r)) fill = "#3a2f14";
      else if ((q === START[0] && r === START[1])) fill = "#14303a";
      if (reach.some(([a, b]) => a === q && b === r)) fill = "#274a33";
      if (selectedCell && selectedCell[0] === q && selectedCell[1] === r) fill = "#24405a";
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = isCitadel(q, r) || isGate(q, r) ? "#c9a45c" : "rgba(201,164,92,.35)";
      ctx.lineWidth = isGate(q, r) ? 2 : 1;
      ctx.stroke();
    }
  }
  // крепость «Цитадель данных» (вымышленная) и ворота
  const cc = hexCenterXY(6, 2, s);
  ctx.fillStyle = "#ecd08e";
  ctx.font = `${Math.round(s * 0.8)}px serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("🏰", cc.x, cc.y + 1);
  const gc = hexCenterXY(GATE[0], GATE[1], s);
  ctx.strokeStyle = "#ecd08e"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(gc.x, gc.y, s * 0.42, 0, Math.PI * 2); ctx.stroke();
  // стартовая клетка
  const st = hexCenterXY(START[0], START[1], s);
  ctx.strokeStyle = "rgba(120,220,255,.7)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(st.x, st.y, s * 0.3, 0, Math.PI * 2); ctx.stroke();
  // юнит (с учётом анимации)
  if (activeUnit) {
    let q = activeUnit.q, r = activeUnit.r;
    if (anim) {
      const t = Math.min(1, (performance.now() - anim.t0) / anim.dur);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const x1 = hexCenterXY(anim.from[0], anim.from[1], s), x2 = hexCenterXY(anim.to[0], anim.to[1], s);
      drawUnit(ctx, x1.x + (x2.x - x1.x) * e, x1.y + (x2.y - x1.y) * e, s);
    } else drawUnit(ctx, hexCenterXY(q, r, s).x, hexCenterXY(q, r, s).y, s);
  }
}
function drawUnit(ctx, x, y, s) {
  const rad = s * 0.62;
  ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fillStyle = "#2a4d8f"; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = selected ? "#ecd08e" : "#c9a45c"; ctx.stroke();
  const sc = (rad * 1.4) / 24;
  ctx.save();
  ctx.translate(x - 12 * sc, y - 12 * sc); ctx.scale(sc, sc);
  ctx.beginPath();
  const p = new Path2D(unitIcon(activeUnit ? activeUnit.type : "phalanx"));
  ctx.fillStyle = "#f2e3bd"; ctx.fill(p);
  ctx.restore();
}
function hitCell(px, py) {
  const s = els._size; let best = null, bd = Infinity;
  for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
    const c = hexCenterXY(q, r, s);
    const d = (c.x - px) * (c.x - px) + (c.y - py) * (c.y - py);
    if (d < bd) { bd = d; best = [q, r]; }
  }
  if (bd > (s * 1.15) * (s * 1.15)) return null;
  return best;
}
function arenaClick(ev) {
  if (!activeUnit) return;
  const rect = els.canvas.getBoundingClientRect();
  const cell = hitCell(ev.clientX - rect.left, ev.clientY - rect.top);
  if (!cell) return;
  const [q, r] = cell;
  if (anim) return; // во время анимации движение заблокировано
  const here = activeUnit.q === q && activeUnit.r === r;
  if (here) { selected = !selected; selectedCell = null; drawArena(); return; }
  if (selected && isAdjacent([activeUnit.q, activeUnit.r], [q, r])) {
    const from = [activeUnit.q, activeUnit.r];
    anim = { from, to: [q, r], t0: performance.now(), dur: RM ? 0 : 170 };
    activeUnit.q = q; activeUnit.r = r;
    startRaf(); drawArena();
    // страховка: если rAF не тикает (скрытая вкладка), анимация доигрывается по таймеру
    setTimeout(finishAnimIfDue, anim.dur + 150);
    return;
  }
  // недопустимая/несмежная клетка или выход за границу — положение не меняется;
  // клик по другому объекту просто снимает подсветку соседей
  if (selected) { selected = false; drawArena(); }
}
function finishAnimIfDue() {
  if (!anim || (performance.now() - anim.t0) < anim.dur) return;
  anim = null; save(); afterMove();
}
function startRaf() {
  if (rafId) return;
  rafStart = Date.now();
  const loop = () => {
    rafId = 0;
    if (els.arena.hidden) { anim = null; return; } // позиция уже применена; анимацию сбрасываем, иначе клики замертво блокируются
    drawArena();
    finishAnimIfDue();
    if (Date.now() - rafStart < 1200) rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}
function stopRaf() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }
// при уходе вкладки в фон анимация доигрывается мгновенно (rAF там приостановлен)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && anim) { stopRaf(); anim = null; save(); if (!els.arena.hidden) afterMove(); }
});
function afterMove() {
  drawArena();
  if (isGate(activeUnit.q, activeUnit.r) && !completed) els.trial.hidden = false;
  else els.trial.hidden = true;
}
function doTrial() {
  if (completed || !activeUnit || !isGate(activeUnit.q, activeUnit.r)) return; // повторное нажатие не дублирует
  completed = true;
  state = "completed";
  els.trial.hidden = true;
  els.receipt.hidden = false;
  save();
}

function syncDeco() {
  els.deco.hidden = !activeUnit;
  els.receipt.hidden = !completed;
  els.deco.setAttribute("role", "button");
  els.deco.setAttribute("aria-label", "Цитадель данных — открыть арену");
  els.deco.tabIndex = 0;
  if (!els._decoBound) {
    els._decoBound = true;
    on(els.deco, "click", () => { if (activeUnit && !visibleOverlay()) openModal(els.arena, "arena_active"); });
    on(els.deco, "keydown", (ev) => { if ((ev.key === "Enter" || ev.key === " ") && activeUnit && !visibleOverlay()) { ev.preventDefault(); openModal(els.arena, "arena_active"); } });
  }
}

// ---------- сохранение (только несекретное состояние игры) ----------
function save() {
  try {
    const key = SAVE_KEY;
    if (!activeUnit) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ v: 1, u: activeUnit.type, q: activeUnit.q, r: activeUnit.r, c: completed ? 1 : 0 }));
  } catch (e) { /* недоступно — играем без сохранения */ }
}
function restore() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (!d || d.v !== 1 || !UNITS.some((u) => u.id === d.u) || !inArena(d.q | 0, d.r | 0)) return;
    activeUnit = { type: d.u, q: d.q | 0, r: d.r | 0 };
    completed = !!d.c;
    selected = true;
    state = "arena_active";
    syncDeco();
  } catch (e) { /* повреждено — игнорируем */ }
}
function resetAll() {
  stopRaf(); anim = null;
  activeUnit = null; selected = false; selectedCell = null; completed = false; pickedUnit = null;
  els.receipt.hidden = true; els.trial.hidden = true; els.place.disabled = true;
  els.units.querySelectorAll(".ee-sel").forEach((x) => { x.classList.remove("ee-sel"); x.setAttribute("aria-checked", "false"); });
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* noop */ }
  syncDeco();
  closeModal();
  state = "locked";
}

// ---------- старт ----------
function boot() {
  buildDom();
  restore();
  if (activeUnit && isGate(activeUnit.q, activeUnit.r) && !completed) els.trial.hidden = false;
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
else boot();

// read-only хук диагностики для приёмки и будущего QA (никаких секретов, только состояние)
window.__eeDebug = () => ({
  state, unit: activeUnit ? { type: activeUnit.type, q: activeUnit.q, r: activeUnit.r } : null,
  selected: !!selected, anim: !!anim, completed: !!completed,
});
