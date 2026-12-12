// Top-bar search over cities, states and (V0.8 EMI04) EMIAS organisations: prefix matches first, then word-prefix,
// then substring; ties by population. EMIAS entries come from the ext/emias layer API (window.__app.emias) lazily,
// so this file keeps working when the extension or its data is absent.
import { esc, popShort } from "../format.js";
import { icon } from "../ui/icon.js";

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim();
const MAX = 8;

// --- EMIAS (EMI04) ------------------------------------------------------------------
// Провайдер ленивый: ext/emias ставится после инициализации панели и может отсутствовать
// (нет данных) — тогда поиск остаётся обычным, без единой строки про организации.
const emias = () => (typeof window !== "undefined" && window.__app?.emias) || null;
// Полный список открывает «емиас» (кириллица, как нормализуется владельцем), «emias» и пр.
const EMIAS_FULL = new Set(["емиас", "емиас список", "emias", "emias list", "медицинские организации", "мед организации"]);
const NOT_CONFIRMED = "адрес на карте не подтверждён";

/** Честный счётчик: берётся из list()/stats API, «420» нигде не хардкодится. */
function emiasCounter() {
  const em = emias();
  if (!em) return null;
  const all = em.list();
  const onMap = all.reduce((n, o) => n + (o.point_on_map ? 1 : 0), 0);
  return { total: all.length, onMap, unconfirmed: all.length - onMap };
}
const counterHtml = (c) =>
  `<div class="sr-emias-count" style="padding:6px 10px;font-size:12px;color:#9aa7b8;border-top:1px solid rgba(255,255,255,.08)">организаций: ${c.total} · на карте: ${c.onMap} · ${c.unconfirmed} — ${NOT_CONFIRMED}</div>`;

const orgNoteHtml = (o) =>
  (o.point_on_map ? esc(o.address || "") : `<em style="color:#e08585">${NOT_CONFIRMED}</em>`) +
  `<small style="display:block;color:#7c8698">${esc(o.address || "")}</small>`;

const orgRow = (o) =>
  `<div class="sr-item sr-emias" role="option" data-org="${esc(o.id)}" title="${esc(o.name)} — ${esc(o.address || "")}">
    <span class="sr-ic">${icon("health", "⚕", { size: 16 })}</span>
    <span class="sr-main"><b>${esc(o.name)}</b><span class="sr-sub">${orgNoteHtml(o)}</span></span>
    <span class="sr-pop"></span></div>`;

/**
 * opts: {cities, states (list of {name, abbr, population?}), onPick({kind:'city'|'state', city?, index?})}
 */
export function initSearch(opts) {
  const input = document.getElementById("search-input");
  const box = document.getElementById("search-results");
  if (!input || !box) return { focus() {}, close() {}, get isOpen() { return false; } };
  // The full placeholder only fits the wide search box; narrower ones say just "Search".
  const narrow = matchMedia("(max-width: 1120px)");
  const setPlaceholder = () => (input.placeholder = narrow.matches ? "Поиск" : "Поиск городов и районов");
  setPlaceholder();
  narrow.addEventListener?.("change", setPlaceholder);

  const entries = [];
  for (const c of opts.cities || []) {
    // Historic/foreign aliases (c.aliases, e.g. Райвола/Raivola → Рощино) also match; results still show c.name.
    entries.push({ kind: "city", city: c, name: c.name, n: norm(c.name), full: norm(c.full), pop: c.population || 0,
      sub: c.full || "", label: c.name, ali: (Array.isArray(c.aliases) ? c.aliases : []).map(norm).filter(Boolean) });
  }
  (opts.states || []).forEach((s, index) => {
    if (!s) return;
    entries.push({ kind: "state", index, name: s.name, n: norm(s.name), full: norm(s.abbr), abbr: (s.abbr || "").toLowerCase(),
      pop: s.population || 0, sub: "Район", label: s.name });
  });

  let results = [];
  let sel = -1;
  let emiasMode = false; // полный список ЕМИАС (все записи, скролл)

  function score(e, q) {
    if (e.abbr && e.abbr === q) return 0;
    if (e.n.startsWith(q)) return e.n === q ? 0 : 1;
    if ((" " + e.n).includes(" " + q)) return 2;
    if ((" " + e.full).includes(" " + q)) return 3;
    if (e.n.includes(q)) return 4;
    if (e.full.includes(q)) return 5;
    for (const a of e.ali || []) {
      if (a.startsWith(q)) return 6;
      if (a.includes(q)) return 7;
    }
    return -1;
  }

  function query(q) {
    q = norm(q);
    if (!q) return [];
    const out = [];
    for (const e of entries) {
      const s = score(e, q);
      if (s >= 0) out.push([s, e]);
    }
    out.sort((a, b) => a[0] - b[0] || b[1].pop - a[1].pop);
    return out.slice(0, MAX).map((x) => x[1]);
  }

  function position() {
    const r = input.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, 320), window.innerWidth - 16);
    box.style.top = r.bottom + 6 + "px";
    box.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, r.left)) + "px";
    box.style.width = width + "px";
  }

  // Строка-кнопка «показать все»: открывает полный список (все записи, не только top-MAX).
  const showAllRow = (c, more) =>
    `<div class="sr-item sr-emias-more" role="option" data-emias-all="1">
      <span class="sr-ic">${icon("list", "≡", { size: 16 })}</span>
      <span class="sr-main"><b>ЕМИАС: показать все организации</b><span class="sr-sub">ещё ${more} из ${c.total}</span></span>
    </div>`;

  function render() {
    if (emiasMode) {
      const em = emias();
      const all = em ? em.list() : [];
      box.innerHTML = `<div class="sr-emias-list" style="max-height:62vh;overflow-y:auto">${all.map(orgRow).join("")}</div>` + counterHtml(emiasCounter());
      box.hidden = false;
      input.setAttribute("aria-expanded", "true");
      position();
      return;
    }
    // Merged EMIAS hits (EMI04): capped rows + honest counter + a row that opens the full list.
    // Считаем ДО ветки «пусто»: запрос вида «поликлиника» не матчит ни один город,
    // но организации ЕМИАС показать обязан.
    const em = emias();
    let emHtml = "";
    if (em && input.value.trim()) {
      const hits = em.list(input.value.trim()).slice(0, MAX);
      if (hits.length) {
        const c = emiasCounter();
        emHtml = hits.map(orgRow).join("") + counterHtml(c);
        const more = c.total - hits.length;
        if (more > 0) emHtml += showAllRow(c, more);
      }
    }
    if (!results.length) {
      if (emHtml) {
        box.innerHTML = emHtml;
        box.hidden = false;
        input.setAttribute("aria-expanded", "true");
        position();
        return;
      }
      box.innerHTML = input.value.trim() ? `<div class="sr-empty">Ни один город или район не совпал с «${esc(input.value.trim())}»</div>` : "";
      box.hidden = !input.value.trim();
      input.setAttribute("aria-expanded", String(!box.hidden));
      input.removeAttribute("aria-activedescendant");
      if (!box.hidden) position();
      return;
    }
    let html = results
      .map((e, i) => `<div class="sr-item ${i === sel ? "sel" : ""}" role="option" id="sr-${i}" aria-selected="${i === sel}" data-i="${i}">
        <span class="sr-ic">${e.kind === "state" ? icon("terrain", "🗺️", { size: 16 }) : icon("pop", "🏙️", { size: 16 })}</span>
        <span class="sr-main"><b>${esc(e.label)}</b><span class="sr-sub">${esc(e.sub)}</span></span>
        <span class="sr-pop">${e.pop ? popShort(e.pop) : ""}</span></div>`)
      .join("");
    html += emHtml;
    box.innerHTML = html;
    box.hidden = false;
    input.setAttribute("aria-expanded", "true");
    if (sel >= 0) input.setAttribute("aria-activedescendant", `sr-${sel}`);
    else input.removeAttribute("aria-activedescendant");
    position();
  }

  // Клик по организации (EMI04): подтверждённая — фокус карты на её точку (фокус слоя ext/emias);
  // неподтверждённая — НИКОГДА не летит на выдуманные lon/lat, а выделяет район (app.selectState по
  // district_fips=slug районов карты) либо ничего, если район не находится.
  function chooseOrg(id) {
    const em = emias();
    const o = em && em.list().find((x) => x.id === id);
    close();
    input.value = "";
    input.blur();
    if (!em || !o) return;
    if (o.point_on_map) em.focusOrg(id);
    else {
      const app = window.__app;
      if (app && typeof app.selectState === "function") app.selectState(o.district, { fly: true });
    }
  }

  function choose(i) {
    const e = results[i];
    if (!e) return;
    close();
    input.value = "";
    input.blur();
    opts.onPick(e.kind === "city" ? { kind: "city", city: e.city } : { kind: "state", index: e.index });
  }

  function close() {
    box.hidden = true;
    results = [];
    sel = -1;
    emiasMode = false;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  input.addEventListener("input", () => {
    results = query(input.value);
    sel = results.length ? 0 : -1;
    emiasMode = !!emias() && EMIAS_FULL.has(norm(input.value));
    render();
  });
  input.addEventListener("focus", () => {
    if (input.value.trim()) {
      results = query(input.value);
      sel = results.length ? 0 : -1;
      emiasMode = !!emias() && EMIAS_FULL.has(norm(input.value));
      render();
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!results.length) return;
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      render();
      box.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (emiasMode) return; // полный список — только кликом по нужной строке
      if (results.length) choose(Math.max(0, sel));
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!box.hidden && input.value) { input.value = ""; close(); }
      else { close(); input.blur(); }
    }
  });
  input.addEventListener("blur", () => setTimeout(() => {
    if (document.activeElement !== input) close();
  }, 150));
  box.addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus in the input
  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-emias-all]")) { emiasMode = true; render(); return; }
    const org = e.target.closest("[data-org]");
    if (org) { chooseOrg(org.dataset.org); return; }
    const it = e.target.closest(".sr-item");
    if (it) choose(+it.dataset.i);
  });
  box.addEventListener("pointermove", (e) => {
    const it = e.target.closest(".sr-item");
    if (it && +it.dataset.i !== sel) {
      sel = +it.dataset.i;
      box.querySelectorAll(".sr-item").forEach((x, i) => {
        x.classList.toggle("sel", i === sel);
        x.setAttribute("aria-selected", String(i === sel));
      });
    }
  });
  window.addEventListener("resize", () => !box.hidden && position());

  return {
    focus() {
      input.focus();
      input.select();
    },
    close() {
      close();
      input.blur();
    },
    query,
    get isOpen() { return document.activeElement === input || !box.hidden; },
  };
}
