// Цивилопедия (ТЗ V0.6 §4–5): оверлей со статьями базы знаний v04/data/civilopedia/districts.json.
//
//   * Кнопка «Цивилопедия» в верхней панели (рядом с Советниками/Ласточкой) открывает полноэкранный оверлей:
//     поле поиска (подстрока по title + aliases + keywords, регистронезависимо, ё=е), чипы категорий
//     (territories и прочие из самих данных), карточки статей с блоком «Источники» (publisher, ссылка url,
//     retrieved_at, license).
//   * Закрытие — крестик, Esc (перехват на capture-фазе окна: пока оверлей открыт, клавиши не утекают в карту).
//   * Связь со статьями City View (критерий ТЗ «связать статьи с игровыми объектами»): screen.js вставляет
//     в шапку карточки города кнопку [data-cpart=<articleId>] через window.__spbcivPedia.articleButton(city);
//     клик по любой такой кнопке открывает оверлей, отфильтрованный по этой статье.
//   * Совпадение статьи с городом: alias/title == name, == name + « район» (районы СПб называются
//     «Приморский», а статьи — «Приморский район …»), == full (NFC, lower, ё=е).
// Данные грузятся своим fetch с кэшем промиса (app.loadData не годится: name должен пройти ^[a-z0-9_-]+$).
import { esc } from "../../format.js";

// Безопасность innerHTML: все поля JSON интерполируются только через esc() (format.js: &<>"'), ссылки — через /^https?:\u002F\u002F/i.
// B18 lazy: индекс (метаданные без body) + тела по запросу. Fallback на
// districts.json целиком — dev-режим без index.json не должен ломаться.
const DATA_URL = "data/civilopedia/districts.json";
const INDEX_URL = "data/civilopedia/index.json";
const COVERAGE_URL = "data/civilopedia/coverage.json";
const bodyUrl = (id) => `data/civilopedia/bodies/${encodeURIComponent(id)}.json`;
const CAT_LABELS = {
  territories: "Территории", nature: "Природа", heritage: "Наследие", history: "История",
  governance: "Управление", population: "Население", culture: "Культура", people: "Люди", transport: "Транспорт",
};
const norm = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/ё/g, "е").trim();

// Deep links (CP03): захват хэша на этапе вычисления модуля — бортовый роутер
// (app/urlstate.js) при старте перезаписывает URL своим formatHash и сносит
// #/civ/<id> до того, как install() успевает его прочитать.
const BOOT_HASH = location.hash;

function injectCss() {
  if (document.getElementById("civilopedia-css")) return;
  const l = document.createElement("link");
  l.id = "civilopedia-css";
  l.rel = "stylesheet";
  l.href = new URL("../../../../css/civilopedia.css", import.meta.url).href;
  document.head.appendChild(l);
}

export async function install(app) {
  injectCss();

  // --- данные ----------------------------------------------------------------------------------------------------
  let dataP = null;
  let arts = []; // статьи (массив)
  let byId = new Map();
  const bodyCache = new Map(); // id → Promise<body-doc|null> (кэш тел, B18)
  const getJson = (url) =>
    fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return r.json();
    });
  const ensureData = () =>
    (dataP ??= getJson(INDEX_URL)
      .catch(() => getJson(DATA_URL)) // index 404 → полный файл (dev без mirror)
      .then((d) => {
        arts = Array.isArray(d) ? d : [];
        byId = new Map(arts.map((a) => [a.id, a]));
        // Снимок привязок для приёмочного смоука (CDP): id статьи → map_ref.
        window.__spbcivMapRefs = Object.fromEntries(
          arts.filter((a) => a.map_ref).map((a) => [a.id, a.map_ref]));
        return arts;
      })
      .catch((err) => {
        console.info(`civilopedia: ${err.message || err}`);
        return [];
      }));

  // V08 CP02-COVERAGE: отчёт «раздел -> число статей» (18 разделов таксономии
  // SPEC_V08 §8.3). Только помечает пустые разделы; lazy-механизм не трогает.
  let covP = null;
  let coverageSecs = []; // разделы coverage.json ([] при недоступности — UI как прежде)
  const ensureCoverage = () =>
    (covP ??= getJson(COVERAGE_URL)
      .then((c) => {
        coverageSecs = Array.isArray(c?.sections) ? c.sections : [];
        return coverageSecs;
      })
      .catch((err) => {
        console.info(`civilopedia coverage: ${err.message || err}`);
        return [];
      }));

  /** Тело статьи по id: fetch bodies/<id>.json при открытии, кэш в Map (B18). */
  function loadBody(id) {
    const a = byId.get(id);
    if (!a || a.body) return;
    let p = bodyCache.get(id);
    if (!p) {
      p = getJson(bodyUrl(id)).catch((err) => {
        console.info(`civilopedia body: ${err.message || err}`);
        return null;
      });
      bodyCache.set(id, p);
    }
    p.then((doc) => {
      if (!doc || typeof doc.body !== "string") return;
      a.body = doc.body;
      if (doc.body_source) a.body_source = doc.body_source;
      if (doc.body_status) a.body_status = doc.body_status;
      if (!root.hidden && state.focus === id) renderList();
    });
  }

  // alias/title → [articleId] (по нормализованным ключам)
  const aliasMap = () => {
    const m = new Map();
    for (const a of arts) {
      for (const k of [a.title, ...(Array.isArray(a.aliases) ? a.aliases : [])]) {
        const key = norm(k);
        if (!key) continue;
        (m.get(key) ?? m.set(key, []).get(key)).push(a.id);
      }
    }
    return m;
  };
  let amap = new Map();

  /** Статья, чей alias/title совпадает с названием города (name, name+«район», full). */
  function articleIdForPlace(city) {
    if (!city || !amap.size) return null;
    for (const key of [norm(city.name), norm(`${city.name} район`), norm(city.full)]) {
      const hit = amap.get(key);
      if (hit) return hit[0];
    }
    return null;
  }
  /** HTML кнопки в шапку City View (одна вставка в screen.js; клик ловит делегат ниже). */
  const articleButton = (city) => {
    const id = articleIdForPlace(city);
    if (!id) return "";
    return `<button type="button" class="cip-open-link" data-cpart="${esc(id)}" title="Открыть статью Цивилопедии об этом месте">${icon16}<span>Статья в Цивилопедии</span></button>`;
  };
  const icon16 = `<svg class="icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 3.5h7a2 2 0 0 1 1.8 1.1A2 2 0 0 1 14.6 3.5H21v15h-6.7a2.5 2.5 0 0 0-2.3 1.5 2.5 2.5 0 0 0-2.3-1.5H4z" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>`;

  // --- оверлей ---------------------------------------------------------------------------------------------------
  const root = document.createElement("div");
  root.id = "civilopedia";
  root.className = "cip";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Цивилопедия");
  root.hidden = true;
  root.innerHTML = `
    <div class="cip-card">
      <header class="cip-head">
        <span class="cip-emblem" aria-hidden="true">${icon16}</span>
        <h2>Цивилопедия</h2>
        <input id="cip-query" class="cip-query" type="search" placeholder="Поиск: название, ключевые слова, aliases…" aria-label="Поиск по статьям Цивилопедии" autocomplete="off">
        <button type="button" class="cip-close" aria-label="Закрыть Цивилопедию (Esc)" title="Закрыть (Esc)">✕</button>
      </header>
      <div class="cip-cats" role="toolbar" aria-label="Категории статей"></div>
      <div class="cip-meta" aria-live="polite"></div>
      <div class="cip-list"></div>
    </div>`;
  document.body.appendChild(root);
  const elQ = root.querySelector(".cip-query");
  const elCats = root.querySelector(".cip-cats");
  const elMeta = root.querySelector(".cip-meta");
  const elList = root.querySelector(".cip-list");
  let restoreFocus = null;
  const state = { q: "", cat: null, focus: null };
  // --- deep links #/civ/<id> (CP03) ------------------------------------------------------------------------------
  let hashLock = false; // хэш-изменения, вызванные самим оверлеем, не перерабатываем
  const CIV_RE = /^#\/civ\/(.+)$/;
  const hashArticle = (hash) => {
    const m = (hash ?? location.hash).match(CIV_RE);
    if (!m) return null;
    let id = m[1]; try { id = decodeURIComponent(id); } catch { /* сырой id как есть */ }
    return byId.has(id) ? id : null;
  };
  const setHash = (id) => {
    hashLock = true;
    // replaceState не порождает hashchange/popstate — бортовый роутер не перезапускается
    // и не сбрасывает камеру на статьях; back/forward по-прежнему работают через listener ниже.
    const frag = id ? `#/civ/${encodeURIComponent(id)}` : "";
    try { history.replaceState(null, "", location.pathname + location.search + frag); } catch { /* песочница без history: оверлей работает, ссылка не обновляется */ }
    hashLock = false;
  };
  /** Город на карте, сопоставленный статье (переход статья→карта). */
  const cityForArticle = (id) => (app.data?.cities || []).find((c) => articleIdForPlace(c) === id) || null;
  // V07-06 (ТЗ п.5): детерминированная привязка статьи к карте из data
  // (web/tools/v07/link_map_refs.py): kind=point — конкретный объект (станция,
  // роща, озеро), kind=city — город/район; старая эвристика остаётся фолбэком.
  const mapRefFor = (id) => {
    const ref = byId.get(id)?.map_ref;
    return ref && (ref.kind === "point" || ref.kind === "city") ? ref : null;
  };

  const matches = (a, q) => {
    const hay = [a.title, ...(a.aliases || []), ...(a.keywords || [])].map(norm).join("\n");
    return hay.includes(q);
  };
  const cardHtml = (a) => {
    const srcs = (Array.isArray(a.sources) ? a.sources : []).map((s) => {
      const url = /^https?:\/\//i.test(s.url || "") ? s.url : "";
      const t = esc(s.title || s.url || "");
      const link = url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${t}</a>` : t;
      return `<li><span class="cip-pub">${esc(s.publisher || "—")}</span> · ${link}${s.retrieved_at ? ` <span class="cip-date">· получено ${esc(s.retrieved_at)}</span>` : ""}${s.license ? ` <span class="cip-lic">· ${esc(s.license)}</span>` : ""}</li>`;
    }).join("");
    return `<article class="cip-item" id="cip-${esc(a.id)}" data-article="${esc(a.id)}">
      <h3>${esc(a.title)}</h3>
      <div class="cip-cats-inline">${(a.categories || []).map((c) => `<span class="cip-chip mini">${esc(CAT_LABELS[c] || c)}</span>`).join("")}</div>
      <p class="cip-summary">${esc(a.summary || "")}</p>
      ${a.body ? `<details class="cip-body"><summary>Статья · ${a.body.length} знаков</summary>
        <div class="cip-prose">${a.body.split("\n\n").map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      </details>` : ""}
      ${a.body_source ? `<p class="cip-lic-note">Тело статьи: CC BY-SA 4.0 — текст и список авторов: <a href="${esc(a.body_source)}" target="_blank" rel="noopener">оригинал в Википедии</a>. Используется на условиях лицензии.</p>` : ""}
      <details class="cip-src"><summary>Источники (${(a.sources || []).length})</summary><ul>${srcs}</ul></details>
    </article>`;
  };
  function renderList() {
    const q = norm(state.q);
    let vis = !state.focus
      ? arts.filter((a) => (!q || matches(a, q)) && (!state.cat || (a.categories || []).includes(state.cat)))
      : [byId.get(state.focus)].filter(Boolean);
    const focusCity = state.focus ? cityForArticle(state.focus) : null;
    const focusRef = state.focus ? mapRefFor(state.focus) : null;
    elMeta.innerHTML = state.focus
      ? `Статья <button type="button" class="cip-back">← Каталог</button>${focusRef || focusCity ? ` <button type="button" class="cip-tomap" data-tomap="${esc(state.focus)}" title="Закрыть статью и выделить объект на карте">📍 Показать на карте</button>` : ""}`
      : `${vis.length} ${plural(vis.length, "статья", "статьи", "статей")} · всего ${arts.length}`;
    const covSec = state.cat ? coverageSecs.find((s) => s.id === state.cat && s.empty) : null;
    const covEmpty = covSec ? `<p class="cip-empty">В разделе «${esc(covSec.title_ru || covSec.id)}» статей пока нет.</p>` : "";
    elList.innerHTML = vis.length ? vis.map(cardHtml).join("") : covEmpty
      || `<p class="cip-empty">Ничего не найдено. Попробуйте другое слово или сбросьте фильтр категории.</p>`;
    elCats.querySelectorAll("button").forEach((b) => {
      const c = b.dataset.cat || null;
      b.classList.toggle("on", c === state.cat && !state.focus);
      b.setAttribute("aria-pressed", String(c === state.cat && !state.focus));
    });
  }
  const plural = (n, a, b, c) => {
    const m10 = n % 10, m100 = n % 100;
    return n === 1 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c;
  };
  function renderCats() {
    const cats = [...new Set(arts.flatMap((a) => a.categories || []))];
    // V08 CP02-COVERAGE: разделы таксономии без статей — отдельным чипом с
    // честной отметкой; данных больше ниоткуда, битых ссылок на статьи нет.
    for (const s of coverageSecs) if (s.empty && !cats.includes(s.id)) cats.push(s.id);
    cats.sort();
    const chipLabel = (c) => CAT_LABELS[c] || coverageSecs.find((s) => s.id === c)?.title_ru || c;
    const chip = (c) => {
      const n = arts.reduce((acc, a) => acc + ((a.categories || []).includes(c) ? 1 : 0), 0);
      const mark = n ? "" : " · статей пока нет";
      return `<button type="button" data-cat="${esc(c)}" class="cip-chip${n ? "" : " cip-chip-empty"}" aria-pressed="false">${esc(chipLabel(c))}${mark}</button>`;
    };
    elCats.innerHTML =
      `<button type="button" data-cat="" class="cip-chip on" aria-pressed="true">Все</button>` +
      cats.map(chip).join("");
  }

  function open(opts = {}) {
    state.q = opts.query ?? "";
    state.cat = opts.category ?? null;
    state.focus = opts.article && byId.has(opts.article) ? opts.article : null;
    elQ.value = state.q;
    renderList();
    root.hidden = false;
    document.body.classList.add("cip-open");
    setHash(state.focus);
    if (state.focus) loadBody(state.focus); // B18: тело догружается при открытии
    restoreFocus = document.activeElement;
    elQ.focus?.();
    if (state.focus) requestAnimationFrame(() => document.getElementById(`cip-${CSS.escape(state.focus)}`)?.scrollIntoView({ block: "start" }));
  }
  function close() {
    if (root.hidden) return;
    if (hashArticle()) setHash(null);
    root.hidden = true;
    document.body.classList.remove("cip-open");
    state.focus = null;
    try { restoreFocus?.focus?.(); } catch { /* окно могло закрыться */ }
    restoreFocus = null;
  }

  elQ.addEventListener("input", () => { state.q = elQ.value; if (state.focus) state.focus = null; renderList(); });
  elCats.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cat]");
    if (!b) return;
    state.focus = null;
    state.cat = b.dataset.cat || null;
    renderList();
  });
  root.addEventListener("click", (e) => {
    if (e.target.closest(".cip-close")) return close();
    if (e.target.closest(".cip-back")) { state.focus = null; renderList(); return; }
    const tm = e.target.closest(".cip-tomap");
    if (tm) {
      const id = tm.dataset.tomap;
      const ref = mapRefFor(id);
      close();
      if (ref && ref.kind === "point" && Number.isFinite(ref.x) && app.cam) {
        app.cam.flyTo(ref.x, ref.y, app.cam.scale, 650); // конкретный объект: станция, роща, озеро
        app.requestDraw(); // кадр-пинка: полёт камеры исполняется в цикле отрисовки
        return;
      }
      const city = (ref && ref.kind === "city"
        ? (app.data?.cities || []).find((c) => c.name === ref.ref || c.full === ref.ref)
        : null) || cityForArticle(id);
      if (city) app.selectCity(city, { fly: true });
      return;
    }
    if (e.target === root) return close(); // клик по затемнению
  });
  // Deep link: смена хэша открывает/переключает статью; очистка — закрывает сфокусированный вид.
  window.addEventListener("hashchange", () => {
    if (hashLock) return;
    const id = hashArticle();
    if (id) { open({ article: id }); return; }
    if (!id && !root.hidden && state.focus) close();
  });
  // Кнопки «Статья в Цивилопедии» в City View (и любые будущие [data-cpart]) — делегатом.
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cpart]");
    if (b?.dataset.cpart) { e.preventDefault(); open({ article: b.dataset.cpart }); }
  });
  // Esc и изоляция клавиш: пока оверлей открыт, capture-слушатель не пускает клавиши в обработчик карты.
  window.addEventListener("keydown", (e) => {
    if (root.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (!e.target.closest?.("#civilopedia")) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  app.on("escape", () => { if (!root.hidden) { close(); return true; } return false; });

  // --- кнопка верхней панели -------------------------------------------------------------------------------------
  const btn = app.ui.addTopButton({
    id: "btn-civilopedia", icon: "pedia", label: "Цивилопедия", title: "Цивилопедия: статьи о районах, природе, истории с источниками",
    onClick: () => (root.hidden ? open() : close()),
  });
  btn?.setAttribute("aria-pressed", "false");
  app.on("mode", () => btn?.setAttribute("aria-pressed", String(!root.hidden)));

  await ensureData();
  await ensureCoverage(); // V08 CP02: без этого чипов разделов станет меньше 18
  amap = aliasMap();
  renderCats();
  const bootId = hashArticle(BOOT_HASH) || hashArticle(); // index.html#/civ/<id> открывает статью напрямую (хэш мог быть снят роутером — берём заголоша)
  if (bootId) open({ article: bootId });

  app.civilopedia = {
    open, close,
    get isOpen() { return !root.hidden; },
    articles: () => arts,
    articleIdForPlace,
    articleButton, // screen.js вставляет кнопку в шапку CV именно через этот метод фасада
  };
  window.__spbcivPedia = app.civilopedia;
  // screen.js мог отрисовать шапку City View до готовности данных — дозаполняем шапку текущего города.
  requestAnimationFrame(() => {
    const slot = document.querySelector(".cv-tt");
    if (!slot || slot.querySelector(".cip-open-link")) return;
    const c = app.cityView?.city;
    if (c) slot.insertAdjacentHTML("beforeend", articleButton(c));
  });
}