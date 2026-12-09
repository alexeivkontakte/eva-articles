// The Almanac: what every number means and exactly where it comes from.
import { resolveTables } from "../terrain.js";
import { esc } from "../format.js";
import { parseHex, luminance } from "../color.js";
import { icon, glyph } from "./icon.js";

const COVER_ICON = { forest_deciduous: "l-forest", forest_evergreen: "l-forest", forest_mixed: "l-forest", cropland: "l-farmland", pasture: "l-farmland", urban: "l-developed" };
// Glyph colour that reads on a resource medallion (dark on light faces such as nuclear yellow or silver).
const inkOn = (hex) => {
  try { return /^#[0-9a-f]{6}$/i.test(hex || "") && luminance(parseHex(hex)) > 0.4 ? "#1c1710" : "#f8f0d8"; } catch { return "#f8f0d8"; }
};
const CATEGORY = { energy: "Энергетика", mineral: "Полезные ископаемые", agri: "Сельское хозяйство" };

export function initPedia(data) {
  const modal = document.getElementById("pedia");
  const card = modal.querySelector(".modal-card");
  const nav = document.getElementById("pedia-nav");
  const body = document.getElementById("pedia-body");
  const srcName = (id) => data.sources?.find((s) => s.id === id)?.title || id || "";
  let restoreFocus = null;

  const h2 = (ic, fb, text) => `<h2>${icon(ic, fb, { size: 24 })}<span>${esc(text)}</span></h2>`;

  const pages = {
    "О карте": () => `
      ${h2("pedia", "📖", "О карте")}
      <p>Это настоящий Санкт-Петербург с Ленинградской областью, нарисованный как стратегическая игра. Ничего не
      выдумано: каждая клетка, город и цифра взяты из открытых данных, они перечислены в разделе <i>Источники</i>.</p>
      <h4>Как это устроено</h4>
      <p>Карта спроециана в равновеликую проекцию и разрезана на ${data.world.grid.cols}×${data.world.grid.rows}
      гексов, ${data.world.grid.radius * 2} км из угла в угол. Каждый гекс относится к району под его центром.
      Местность считается по отметкам высот внутри гекса.</p>
      <p><b>Города</b> — Петербург и города Ленобласти; их показатели описывают всю агломерацию, а не только черту
      города.</p>
      <h4>Управление</h4>
      <p>Перетаскивание или стрелки / WASD — панорама · колесо, +/– или двойной клик — зум · клик по городу или
      району открывает карточку · / или ⌘K — поиск · L — переключение линз · R — ресурсы · ? — все горячие клавиши · Esc — закрыть.</p>
      <p>В адресной строке всегда лежит ссылка на то, что вы видите (линза, выбор и вид); кнопка <i>Поделиться</i>
      копирует её или скачивает картинку.</p>\n      <p><a href="about.html">О проекте</a> — авторство движка (Karpathy USACiv, MIT), лицензии и состав заимствований.</p>`,
    "Добыча": () => `
      ${h2("y-production", "⚙️", "Добыча")}
      <p>«Ресурсы» цивилизации, наложенные на реальные измерения. Показатели по работе считают <i>жителей</i>,
      занятых в отрасли (где люди живут, а не где работают). <b>Золото — это ВРП</b>: выпуск за год.</p>
      <table>${data.nation.yields.map((y) => `<tr><td class="ic" style="color:${esc(y.color)}">${glyph(y, 26)}</td><td><b style="color:${esc(y.color)}">${esc(y.label)}${y.key === "gold" ? " (ВРП)" : ""}</b><br>${esc(y.description)}</td></tr>`).join("")}</table>
      <h4>Комфорт и жильё</h4>
      <p>Безработица = безработные ÷ рабочая сила. Аренда ÷ доход = годовая медианная аренда ÷ медианный доход
      домохозяйства: грубый признак доступности жилья, а не доля домохозяйств с бременем платежей.</p>`,
    "Районы": () => `
      ${h2("terrain", "🗺️", "Районы")}
      <p>Кликните любой сухой гекс без города — откроется его район. Показатели района — это итоги и медианы по
      тем же таблицам, что и по городам (${esc(data.nation.vintage)}${data.nation.gdp_vintage ? `; ВРП за ${esc(data.nation.gdp_vintage)}` : ""}),
      а не сумма городов, поэтому сельская территория тоже учтена.</p>
      <p><b>Места</b> («#3 из 19») сравнивают районы между собой; 1 — наивысшее.</p>
      <p>Агломерации, пересекающие границы районов, перечислены в каждом затронутом районе с общими показателями.</p>
      ${data.states ? "" : `<p class="muted">В этой сборке нет статистики районов — панели показывают только названия и города.</p>`}`,
    "Местность": () => {
      const t = data.w?.tables || resolveTables(data.world.tables);
      const hasCover = Array.isArray(data.world.cover);
      const row = (x) => `<tr><td class="nm">${x.color ? `<span class="swatch" style="background:${esc(x.color)}"></span>` : ""}${
        COVER_ICON[x.key] ? icon(COVER_ICON[x.key], "", { size: 15 }) + " " : ""}<b>${esc(x.name)}</b></td><td>${esc(x.rule || "")}</td></tr>`;
      return `
      ${h2("terrain", "🗺️", "Местность")}
      <p>Каждый гекс усредняет отметки высот внутри себя. Рельеф берётся из средней высоты и «шероховатости»
      (стандартного отклонения) отметок; затенение — из перепадов высот с соседями, свет с северо-запада.</p>
      <h4>${icon("l-forest", "🌲", { size: 16 })} Типы поверхности</h4>
      ${hasCover
        ? `<p>Базовый цвет гекса — его главная группа покрытия: самая большая среди измерений внутри.
           Малые значки показывают смесь: деревья растут с долей леса, поля, камыш, кустарник и трава отмечают пашню,
           болота, выгон и луга.</p>
           <table>${t.cover.filter((x) => x.id > 0).map(row).join("")}</table>`
        : `<p class="muted">Слой типов поверхности в этой сборке пуст; суша окрашена по высотам.</p>`}
      <h4>Рельеф</h4>
      <table>${t.relief.map(row).join("")}</table>
      <h4>${icon("r-hydro", "💧", { size: 16 })} Вода</h4>
      <table>${t.water.filter((x) => x.id > 0).map(row).join("")}</table>
      <h4>За краем карты</h4>
      <p class="muted">Территории за пределами региона нарисованы в лёгкой дымке: они нужны для контекста и
      детально не размечены.</p>`;
    },
    "Линзы": () => `
      ${h2("layers", "▤", "Линзы")}
      <p>Линзы перекрашивают карту по одному показателю из районных данных (${esc(data.lenses.vintage)}). Каждый гекс
      опрашивается в 7 точках; район, попавший в часть точек, занимает такую же долю гекса. Маленькие плотные районы,
      ни одна точка в которые не попала, добавляются в гекс своего центра. Доходы и цены жилья осредняются по районам
      гекса с весами по населению.</p>
      <p>Легенда показывает, сколько гексов попало в каждое значение. Наведите или тяните по ней, чтобы оставить на карте только этот диапазон.</p>
      ${(data.lenses.groups || [{ id: null, name: "" }]).map((g) => {
        const ls = data.lenses.lenses.filter((l) => !g.id || l.group === g.id);
        if (!ls.length) return "";
        return `${g.name ? `<h3 class="grp">${icon(`g-${g.id}`, "", { size: 16 })} ${esc(g.name)}</h3>` : ""}${ls.map((l) => `
          <div class="lens-entry"><div class="le-ic">${glyph(l, 26)}</div><div>
          <h4>${esc(l.name)}</h4><p>${esc(l.description)}<br>
          <i class="le-ramp" style="background:linear-gradient(90deg, ${(l.ramp || []).map(esc).join(",")})"></i>
          <span class="muted">Шкала: ${esc(l.scale)}, ${l.domain[0].toLocaleString("ru-RU")}–${l.domain[1].toLocaleString("ru-RU")} ${esc(l.unit)}${
            l.higher_is === "good" ? " · выше — лучше" : l.higher_is === "bad" ? " · выше — хуже" : ""}${l.source ? " · " + esc(srcName(l.source)) : ""}</span></p></div></div>`).join("")}`;
      }).join("")}`,
    "Ресурсы": () => {
      const r = data.resources;
      if (!r?.types?.length) return `${h2("resources", "⛏️", "Ресурсы")}<p class="muted">Слой ресурсов в этой сборке пуст.</p>`;
      const count = new Map();
      for (const it of r.items || []) count.set(it.type, (count.get(it.type) || 0) + 1);
      const cats = [...new Set(r.types.map((t) => t.category || "other"))];
      return `
      ${h2("resources", "⛏️", "Ресурсы")}
      <p>Ресурсы отмечают крупные электростанции, карьеры и месторождения на своих клетках. Показаны только
      значимые объекты: порог отбора каждого типа — в его описании. Отдалённо гекс показывает главный ресурс,
      приблизьтесь — увидите остальные. Клавиша <b>R</b> — показать или скрыть.</p>
      ${cats.map((c) => `<h4>${esc(CATEGORY[c] || c)}</h4><table class="res-table">
        <tr><th></th><th>Тип</th><th>Что считается</th><th>Объектов</th></tr>
        ${r.types.filter((t) => (t.category || "other") === c).map((t) => `<tr>
          <td class="ic"><span class="res-ic" style="background:${esc(t.color || "#24384f")};color:${inkOn(t.color)}">${glyph(t, 20)}</span></td>
          <td class="nm"><b>${esc(t.name)}</b>${t.unit ? `<br><span class="muted">значение в ${esc(t.unit)}</span>` : ""}</td>
          <td>${esc(t.description || "")}<br><span class="muted">Источник: ${esc(srcName(t.source))}</span></td>
          <td class="num">${count.get(t.id) || 0}</td></tr>`).join("")}</table>`).join("")}`;
    },
    "Источники": () => `
      ${h2("pedia", "📖", "Источники")}
      ${data.sources.map((s) => `
        <h4>${esc(s.title)}</h4>
        <p>${esc(s.description)}<br>
        <span class="muted">${esc(s.publisher)} · ${esc(s.license)}${s.vintage ? " · " + esc(s.vintage) : ""} ·
        <a href="${esc(s.homepage)}" target="_blank" rel="noopener">сайт источника</a></span></p>
        <table>${(s.files || []).map((f) => `<tr><td><code>${esc(f.url)}</code></td><td class="muted" style="white-space:nowrap">${esc((f.retrieved || "").slice(0, 10))}<br>${((f.bytes || 0) / 1e6).toFixed(1)} MB</td></tr>`).join("")}</table>`).join("")}`,
  };

  const show = (name) => {
    if (!pages[name]) name = "О карте";
    body.innerHTML = pages[name]();
    body.scrollTop = 0;
    nav.querySelectorAll("button").forEach((b) => {
      const on = b.dataset.page === name;
      b.classList.toggle("active", on);
      b.setAttribute("aria-current", on ? "page" : "false");
    });
  };
  nav.innerHTML = `<div class="hd">Альманах</div>` + Object.keys(pages).map((p) => `<button data-page="${esc(p)}">${esc(p)}</button>`).join("");
  nav.onclick = (e) => {
    const b = e.target.closest("button[data-page]");
    if (b) show(b.dataset.page);
  };
  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    if (restoreFocus && document.contains(restoreFocus)) restoreFocus.focus();
    restoreFocus = null;
  };
  modal.onclick = (e) => {
    if (e.target === modal || e.target.closest("[data-close]")) close();
  };
  // Keep Tab inside the dialog.
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = [...card.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  return {
    open(page = "О карте") {
      if (modal.hidden) restoreFocus = document.activeElement;
      show(page);
      modal.hidden = false;
      (nav.querySelector("button.active") || card.querySelector("[data-close]"))?.focus();
    },
    close,
    get isOpen() {
      return !modal.hidden;
    },
  };
}
