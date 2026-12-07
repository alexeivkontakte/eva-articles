// City View "Citizens" rows: the metro's people as rows of small figures (citizens.json, ACS 1-year).
//
//   citizensHtml(m, data) → HTML      the rows (placeholders for the figure canvases)
//   mountCitizens(host, m, data)       paints the figures and wires the hover / focus read-out
//
// Each row: N figures (workforce 20, ages 10, commute 10 from the file; education and origins 10, rounded here with
// the same largest-remainder method), a caption ("each figure ≈ 72K workers"), a read-out line that a hovered or
// focused figure fills ("1 in 7 workers in San Jose is an engineer, coder or scientist (US: 1 in 14)"), and a thin
// U.S. bar for comparison. A row Census left out is said so, never drawn as zeros.
import { esc, int, pct } from "../../format.js";
import { compact } from "./fmt.js";
import { CATEGORY_COLOR, figureCanvas, loadPainter } from "./figures.js";

const ROWS = [
  { id: "workforce", title: "Рынок труда", sub: "по родам занятий", noun: ["житель", "жителей"], n: null },
  { id: "age", title: "Поколения", sub: "по возрасту", noun: ["житель", "жителей"], n: null },
  { id: "commute", title: "Дорога на работу", sub: "чем добираются", noun: ["работающий", "работающих"], n: null },
  { id: "education", title: "Образование", sub: "взрослые 25 лет и старше", noun: ["взрослый", "взрослых 25+"], n: 10 },
  { id: "nativity", title: "Происхождение", sub: "где родились жители", noun: ["житель", "жителей"], n: 10 },
];

// [singular verb phrase, plural verb phrase] per category, for "1 in 7 workers in X is …" / "7 in 10 … are …".
const PHRASE = {
  workforce: {
    executive: ["руководитель или менеджер", "руководители и менеджеры"],
    engineer: ["инженер, программист или учёный", "инженеры, программисты или учёные"],
    scholar: ["учитель, юрист, артист или работник медиа", "учителя, юристы, артисты или работники медиа"],
    healer: ["работник здравоохранения", "работники здравоохранения"],
    service: ["работник общепита, уборки, ухода или охраны", "работники общепита, уборки, ухода или охраны"],
    clerk: ["работник торговли или офиса", "работники торговли и офисов"],
    farmer: ["занимается сельским хозяйством, рыболовством или лесным делом", "занимаются сельским хозяйством, рыболовством или лесным делом"],
    builder: ["строит, монтирует или ремонтирует", "строят, монтируют или ремонтируют"],
    maker: ["работает на производстве, в транспорте или на складе", "работают на производстве, в транспорте или на складе"],
  },
  age: {
    child: ["ребёнок (до 18)", "дети (до 18)"],
    young: ["молодой человек (18–34)", "молодые люди (18–34)"],
    midlife: ["человек средних лет (35–64)", "люди средних лет (35–64)"],
    elder: ["человек в возрасте 65+", "люди в возрасте 65+"],
  },
  commute: {
    drove_alone: ["едет на работу один на машине", "едут на работу одни на машине"],
    carpool: ["ездит на работу на машине с попутчиками", "ездят на работу на машине с попутчиками"],
    transit: ["ездит на работу на общественном транспорте", "ездят на работу на общественном транспорте"],
    walk: ["ходит на работу пешком", "ходят на работу пешком"],
    other: ["ездит на работу на велосипеде, такси, мотоцикле или иначе", "ездят на работу на велосипеде, такси, мотоцикле или иначе"],
    home: ["работает из дома", "работают из дома"],
  },
  education: {
    less_than_hs: ["без аттестата о среднем образовании", "без аттестата о среднем образовании"],
    high_school: ["со средним образованием, но без вуза", "со средним образованием, но без вуза"],
    some_college: ["с неполным высшим или средним специальным", "с неполным высшим или средним специальным"],
    bachelors: ["с бакалавром (и без более высокой ступени)", "с бакалавром (и без более высокой ступени)"],
    graduate: ["с магистром, специалистом или доктором", "с магистром, специалистом или доктором"],
  },
  nativity: {
    born_in_state: ["родился в своём регионе", "родились в своём регионе"],
    other_state: ["родился в другом регионе страны", "родились в других регионах страны"],
    native_abroad: ["родился за границей или на заморской территории", "родились за границей или на заморских территориях"],
    foreign_born: ["родился в другой стране", "родились в других странах"],
  },
};

// Short legend labels (the file's labels are long).
const SHORT = {
  workforce: { executive: "Руководители", engineer: "Инженеры", scholar: "Учителя и искусство", healer: "Здравоохранение", service: "Сфера услуг",
    clerk: "Торговля и офис", farmer: "Агро", builder: "Строители", maker: "Производство и транспорт" },
  age: { child: "До 18", young: "18–34", midlife: "35–64", elder: "65+" },
  commute: { drove_alone: "Один на машине", carpool: "Машина с попутчиками", transit: "Общественный транспорт", walk: "Пешком", other: "Велосипед и прочее", home: "Из дома" },
  education: { less_than_hs: "Без аттестата", high_school: "Среднее", some_college: "Неполное высшее", bachelors: "Бакалавр", graduate: "Магистр и выше" },
  nativity: { born_in_state: "Свой регион", other_state: "Другой регион", native_abroad: "За границей", foreign_born: "Другая страна" },
};

/** Largest-remainder rounding of counts into n figures (the pipeline's method, for rows without figures). */
export function largestRemainder(counts, keys, n) {
  const tot = keys.reduce((a, k) => a + (counts[k] || 0), 0);
  if (!(tot > 0)) return null;
  const raw = keys.map((k) => ((counts[k] || 0) / tot) * n);
  const out = raw.map(Math.floor);
  let left = n - out.reduce((a, v) => a + v, 0);
  const order = raw.map((v, j) => [v - Math.floor(v), j]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < left; k++) out[order[k][1]]++;
  return Object.fromEntries(keys.map((k, j) => [k, out[j]]));
}

/** "1 из 7", "3 из 10", "меньше, чем 1 из 1000". */
export function oneIn(share) {
  if (share == null || !Number.isFinite(share)) return null;
  if (share <= 0) return { text: "ни один", plural: true };
  if (share < 0.001) return { text: "меньше, чем 1 из 1000", plural: false };
  if (share >= 0.3) {
    const k = Math.round(share * 10);
    return k >= 10 ? { text: "почти все", plural: true } : { text: `${k} из 10`, plural: k !== 1 };
  }
  const n = Math.round(1 / share);
  return { text: `1 из ${int(n)}`, plural: false };
}

function sentence(rowId, key, share, natShare, cityName, noun) {
  const a = oneIn(share);
  if (!a) return "";
  const ph = PHRASE[rowId]?.[key] || ["из этой группы", "из этой группы"];
  const us = oneIn(natShare);
  if (a.text === "почти все")
    return `Почти все ${noun[1]} в ${cityName} — ${ph[1]}${us ? ` (по стране: ${us.text})` : ""}`;
  if (a.text === "ни один")
    return `Среди ${noun[1]} в ${cityName} нет таких: ${ph[1].toLowerCase()}${us ? ` (по стране: ${us.text})` : ""}`;
  return `${a.text} ${noun[1]} в ${cityName} — ${ph[1]}${us ? ` (по стране: ${us.text})` : ""}`;
}

function rowModel(rowDef, row, nat, groups, figuresN) {
  const keys = (groups[rowDef.id] || []).map((g) => g.key);
  const n = figuresN[rowDef.id] ?? rowDef.n ?? 10;
  const figs = row.figures || largestRemainder(row.counts || {}, keys, n);
  const natFigs = nat?.figures || (nat ? largestRemainder(nat.counts || {}, keys, n) : null);
  return { keys, n, figs, natFigs };
}

// Specialists by row/key from the file (ratios from unrounded shares).
function specMap(city) {
  const m = new Map();
  for (const s of city?.specialists || []) m.set(`${s.row}|${s.key}`, s);
  return m;
}

/** The Citizens rows. data = citizens.json (or null / undefined while loading). */
export function citizensHtml(m, data) {
  const c = m.city;
  if (data === undefined) return `<p class="muted cv-note">Загрузка состава жителей…</p>`;
  if (!data || !data.cities) return `<p class="muted cv-note">Состав жителей недоступен.</p>`;
  const row0 = data.cities[c.id];
  if (!row0) {
    return `<p class="muted cv-note">Для ${esc(c.name)} нет таблиц состава жителей в выпуске ${esc(data.vintage || "открытой статистики")} (малые территории в него не входят), поэтому фигур здесь нет.</p>`;
  }
  const nat = data.national || {};
  const groups = data.groups || {};
  const specs = specMap(row0);
  const label = Object.fromEntries(Object.entries(groups).map(([r, gs]) => [r, Object.fromEntries(gs.map((g) => [g.key, g.label]))]));

  // Headline: median age, degrees, foreign-born, and the "great person" call-out (the strongest specialist).
  const med = row0.age?.median, usMed = nat.age?.median;
  const ba = row0.education?.bachelors_plus, usBa = nat.education?.bachelors_plus;
  const fb = row0.nativity?.foreign_born ?? row0.nativity?.shares?.foreign_born;
  const usFb = nat.nativity?.foreign_born ?? nat.nativity?.shares?.foreign_born;
  const chip = (v, us, fmt, lbl, tip) => (v == null ? "" : `<div class="cv-cz-chip" title="${esc(tip)}"><b>${fmt(v)}</b><span>${esc(lbl)}</span>${us != null ? `<small>по стране ${fmt(us)}</small>` : ""}</div>`);
  const top = (row0.specialists || []).find((s) => s.ratio >= (data.rule?.specialist_high ?? 1.5));
  const topRow = ROWS.find((r) => r.id === top?.row);
  const great = top && topRow ? `<div class="cv-great" style="--fc:${esc(CATEGORY_COLOR[top.row]?.[top.key] || "#c9a45c")}">
      <span class="cv-great-fig" data-great="${esc(top.row)}|${esc(top.key)}" aria-hidden="true"></span>
      <div><small>Кого здесь много</small><b>${esc(label[top.row]?.[top.key] || top.key)}</b>
      <span>${pct(top.share, 1)} из ${esc(topRow.noun[1])} здесь против ${pct(top.national, 1)} по стране: в ${top.ratio.toFixed(1)}× больше, чем в среднем по стране.</span></div></div>` : "";

  const rows = ROWS.map((rd) => {
    const row = row0[rd.id];
    const head = `<div class="cv-cz-h"><b>${esc(rd.title)}</b><span>${esc(rd.sub)}</span></div>`;
    if (!row) {
      return `<div class="cv-cz-row missing" data-row="${rd.id}">${head}
        <p class="muted cv-note">Для ${esc(c.name)} нет этой таблицы в выпуске ${esc(data.vintage || "открытой статистики")}, строка пропущена.</p></div>`;
    }
    const { keys, n, figs, natFigs } = rowModel(rd, row, nat[rd.id], groups, data.figures || {});
    if (!figs) return `<div class="cv-cz-row missing" data-row="${rd.id}">${head}<p class="muted cv-note">Нет чисел для этой строки.</p></div>`;
    const per = row.total / n;
    const cells = [];
    for (const k of keys) {
      for (let j = 0; j < (figs[k] || 0); j++) {
        const sp = specs.get(`${rd.id}|${k}`);
        const mark = sp ? (sp.ratio >= 1 ? "up" : "down") : "";
        // One tab stop per category (its first figure), not one per figure.
        cells.push(`<span class="cv-fig${mark ? ` ${mark}` : ""}" tabindex="${j ? -1 : 0}" role="img" data-k="${esc(k)}" aria-label="${esc(label[rd.id]?.[k] || k)}"></span>`);
      }
    }
    // Legend: every category, with its share, the U.S. share and a chevron for specialists. Categories that
    // round to no figure are still listed (greyed), so nothing silently disappears.
    const legend = keys.map((k) => {
      const sh = row.shares?.[k], us = nat[rd.id]?.shares?.[k];
      const sp = specs.get(`${rd.id}|${k}`);
      const chev = sp ? `<em class="${sp.ratio >= 1 ? "up" : "down"}" title="в ${sp.ratio.toFixed(1)}× от средней доли по стране">${sp.ratio >= 1 ? "▲" : "▼"}</em>` : "";
      return `<span class="cv-cz-k${figs[k] ? "" : " zero"}" data-k="${esc(k)}" title="${esc(label[rd.id]?.[k] || k)}: ${sh != null ? pct(sh, 1) : "–"}${us != null ? ` (по стране ${pct(us, 1)})` : ""}${figs[k] ? "" : ". Округляется до нуля фигур."}"><i style="background:${esc(CATEGORY_COLOR[rd.id]?.[k] || "#888")}"></i>${esc(SHORT[rd.id]?.[k] || k)} <small>${sh != null ? pct(sh, 0) : "–"}</small>${chev}</span>`;
    }).join("");
    // U.S. comparison bar (shares), aligned with the figures' order.
    const usBar = nat[rd.id]?.shares ? `<div class="cv-cz-us" title="Состав по стране, тот же порядок"><span>Страна</span><div>${keys.map((k) => {
      const s = nat[rd.id].shares[k] || 0;
      return s > 0 ? `<i style="flex:${s};background:${esc(CATEGORY_COLOR[rd.id]?.[k] || "#888")}" title="${esc(SHORT[rd.id]?.[k] || k)}: ${pct(s, 1)} по стране"></i>` : "";
    }).join("")}</div></div>` : "";
    const cap = `Каждая фигурка ≈ ${compact(per)} ${rd.noun[1]} · всего ${compact(row.total)}${rd.n && !row.figures ? " · округлено здесь" : ""}`;
    const extra = rd.id === "age" && med != null ? ` · медианный возраст ${med.toFixed(1)}${usMed != null ? ` (по стране ${usMed.toFixed(1)})` : ""}` : "";
    return `<div class="cv-cz-row" data-row="${rd.id}" style="--n:${n}">${head}
      <div class="cv-figs" role="group" aria-label="${esc(rd.title)}: ${keys.filter((k) => figs[k]).map((k) => `${figs[k]} из ${n} ${SHORT[rd.id]?.[k] || k}`).join(", ")}">${cells.join("")}</div>
      ${usBar}
      <div class="cv-cz-out" aria-live="polite" data-default="${esc(cap + extra)}">${esc(cap + extra)}</div>
      <div class="cv-cz-legend">${legend}</div>
    </div>`;
  }).join("");

  const unreliable = row0.reliable === false
    ? `<p class="cv-warn">Малая агломерация: у годового наблюдения здесь большие погрешности, читайте эти цифры как грубые.</p>` : "";
  return `
    <div class="cv-cz-top">
      ${chip(med, usMed, (v) => v.toFixed(1), "медианный возраст", "Медианный возраст жителей")}
      ${chip(ba, usBa, (v) => pct(v, 0), "с высшим образованием", "Взрослые 25+ с дипломом бакалавра или выше")}
      ${chip(fb, usFb, (v) => pct(v, 0), "родились за границей", "Жители, родившиеся в другой стране")}
    </div>
    ${great}
    ${unreliable}
    <div class="cv-cz${row0.reliable === false ? " unreliable" : ""}">${rows}</div>
    <p class="cv-note">${esc(data.vintage || "по открытой статистике (Росстат/СМ СПб)")}. Фигурки округлены (метод наибольших остатков), чтобы строка сходилась; наведите или нажмите фигурку — увидите долю. ▲▼ = не меньше 1.5× или не больше 0.67× от средней доли по стране. Дорога на работу считает работающих, не всех жителей.</p>`;
}

/** Paint the figure canvases and wire the read-outs. */
export function mountCitizens(host, m, data) {
  if (!host || !data?.cities?.[m.city.id]) return;
  const row0 = data.cities[m.city.id];
  const nat = data.national || {};
  const dpr = Math.min(3, Math.max(1, Math.round((devicePixelRatio || 1) * 2) / 2));
  const paintAll = () => {
    host.querySelectorAll(".cv-cz-row[data-row]").forEach((rowEl) => {
      const rid = rowEl.dataset.row;
      rowEl.querySelectorAll(".cv-fig").forEach((el) => {
        const src = figureCanvas(rid, el.dataset.k, 36, dpr);
        const cv = document.createElement("canvas");
        cv.width = src.width;
        cv.height = src.height;
        cv.getContext("2d").drawImage(src, 0, 0);
        el.replaceChildren(cv);
      });
    });
    const g = host.querySelector("[data-great]");
    if (g) {
      const [rid, k] = g.dataset.great.split("|");
      const src = figureCanvas(rid, k, 36, dpr);
      const cv = document.createElement("canvas");
      cv.width = src.width;
      cv.height = src.height;
      cv.getContext("2d").drawImage(src, 0, 0);
      g.replaceChildren(cv);
    }
  };
  paintAll();
  // Once the citizen painter (render/art/people.js) loads, repaint the figures.
  loadPainter().then(() => { if (host.isConnected) paintAll(); });

  host.querySelectorAll(".cv-cz-row[data-row]").forEach((rowEl) => {
    const rid = rowEl.dataset.row;
    const rd = ROWS.find((r) => r.id === rid);
    const row = row0[rid];
    const out = rowEl.querySelector(".cv-cz-out");
    if (!row || !out) return;
    const show = (k) => {
      rowEl.querySelectorAll("[data-k]").forEach((el) => el.classList.toggle("lit", el.dataset.k === k));
      rowEl.classList.toggle("focus", !!k);
      if (!k) {
        out.textContent = out.dataset.default;
        out.classList.remove("on");
        return;
      }
      const sh = row.shares?.[k], us = nat[rid]?.shares?.[k];
      out.innerHTML = `${esc(sentence(rid, k, sh, us, m.city.name, rd.noun))}<small>${sh != null ? pct(sh, 1) : "–"} здесь${us != null ? ` · ${pct(us, 1)} по стране` : ""}${row.counts?.[k] != null ? ` · ≈${compact(row.counts[k])} человек` : ""}</small>`;
      out.classList.add("on");
    };
    let pinned = null;
    rowEl.addEventListener("pointerover", (e) => {
      const el = e.target.closest("[data-k]");
      if (el && rowEl.contains(el)) show(el.dataset.k);
    });
    rowEl.addEventListener("pointerleave", () => show(pinned));
    rowEl.addEventListener("focusin", (e) => {
      const el = e.target.closest("[data-k]");
      if (el) show(el.dataset.k);
    });
    rowEl.addEventListener("focusout", () => show(pinned));
    // A tap pins the category (phones have no hover); another tap on it lets go.
    rowEl.addEventListener("click", (e) => {
      const el = e.target.closest("[data-k]");
      if (!el) return;
      pinned = pinned === el.dataset.k ? null : el.dataset.k;
      show(pinned);
    });
  });
}
