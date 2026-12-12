// City View: профиль «roshino» (Рощино/Райвола, Ленинградская область) — аддитивные секции поверх
// обычных доков. Данные: v04/data/cityview-roshino.json (ETL web/tools/v04/pipelines/build_roshino_view.py
// из civilopedia/pkg/roshino_facts_pack.json). Каждое число/факт — с подписью publisher+url (стиль n4rail).
import { esc, int } from "../../format.js";

export const ROSHINO_TABS = [
  ["cv-history", "История", "clock"],
  ["cv-nature", "Природа", "forest"],
  ["cv-population", "Население", "pop"],
  ["cv-transport", "Транспорт", "rail"],
  ["cv-landmarks", "Достопримечательности", "wonders"],
  ["cv-sodergran", "Сёдергран", "book"],
  ["cv-architecture", "Архитектура", "temple"],
  ["cv-public-spaces", "Пространства", "park"],
  ["cv-economy", "Экономика", "factory"],
];

// Синхронная оболочка: секции есть в DOM сразу (табы/скролл-спай работают), содержимое приходит с loadData.
export function roshinoShell() {
  return ROSHINO_TABS.map(([id, title]) => `
  <section class="cv-sec" id="${id}" data-sec="${id}">
    <h3>${esc(title)}</h3><div class="cv-roshino" data-roshino="${id.slice(3)}"><p class="muted cv-note">Загрузка…</p></div>
  </section>`).join("");
}

const srcLine = (publisher, url, when) => `<small class="cv-src">${url
  ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(publisher || "источник")}</a>`
  : esc(publisher || "")}${when ? ` · ${esc(String(when))}` : ""}</small>`;

function levelRow(l) {
  return `<div class="cv-level">
    <div class="cv-level-top"><b>${int(l.value)}</b><span class="cv-level-l">${esc(l.label)} <small>(${esc(l.counts || "")}, ${esc(String(l.as_of_year || ""))})</small></span></div>
    ${l.note ? `<p class="cv-level-note">${esc(l.note)}</p>` : ""}
    ${srcLine(l.publisher, l.url, l.retrieved_at)}
  </div>`;
}

const factBlock = (f) => `<div class="cv-fact">${esc(f.text)}${srcLine(f.publisher, f.url)}</div>`;
const itemBlock = (it) => `<div class="cv-card cv-ritem"><h5>${esc(it.name)}${it.status ? ` <small class="muted">${esc(it.status)}</small>` : ""}</h5>
  ${it.desc ? `<p>${esc(it.desc)}</p>` : ""}${(it.facts || []).map(factBlock).join("")}
  ${it.caveat ? `<p class="cv-note">${esc(it.caveat)}</p>` : ""}</div>`;

export function roshinoHtml(sec) {
  if (!sec) return `<p class="muted cv-note">Данные профиля недоступны.</p>`;
  if (sec.kind === "eras") {
    return sec.eras.map((e) => `<h4 class="cv-h4">${esc(e.era)}</h4>
      ${e.events.map((ev) => `<div class="cv-ev"><b>${esc(ev.when)}</b> — ${esc(ev.what)}${srcLine(ev.publisher, ev.url, ev.retrieved_at)}</div>`).join("")}`).join("");
  }
  if (sec.kind === "levels") {
    return `<p class="cv-note">${esc(sec.rule || "")}</p>${sec.levels.map(levelRow).join("")}`;
  }
  return sec.items.map(itemBlock).join("");
}
