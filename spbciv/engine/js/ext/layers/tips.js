// Hover tooltips for the map-art layers (HTML strings; every data value is escaped). Each says where the number comes
// from and the caveat that matters for it (FAF values are model estimates; bases have no published headcount; the
// trade arc is a drawing aid; curated landmarks are an editorial pick).
// Подписи — по-русски; тоннаж в тоннах, деньги в ₽ (docs/v05/DATA_AUDIT.md §8).
import { esc, compact, int, pct } from "../../format.js";
import { FORT_KINDS, fortKind, WONDER_KINDS } from "../../render/art/sites.js";
import { MODE_STYLE } from "../../render/art/improvements.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const num = (n, d = 1) => (n == null || !Number.isFinite(n) ? "–" : compact(n));
const sign = (x) => (x > 0 ? "+" : x < 0 ? "−" : "±");
const ru = (s) => s.replace(".", ",");

function usd(n) {
  if (n == null || !Number.isFinite(n)) return "–";
  const a = Math.abs(n);
  if (a >= 1e12) return `₽${ru((n / 1e12).toFixed(2))} трлн`;
  if (a >= 1e9) return `₽${ru((n / 1e9).toFixed(a >= 1e10 ? 1 : 2))} млрд`;
  if (a >= 1e6) return `₽${ru((n / 1e6).toFixed(1))} млн`;
  return `₽${int(n)}`;
}

const HUB_NAME = { L: "Крупный узел", M: "Средний узел", S: "Малый узел", N: "Аэропорт без хаб-функции" };

// DAT03 (V0.8 WONDERLINK): статья Цивилопедии для чуда — детерминированно:
// article_ref (есть только у чудес, где статья реально рассказывает об объекте)
// → иначе lookup района по title/aliases. Выдуманных связей нет: null — ссылки нет.
export function wonderArticleId(x, pedia) {
  if (!pedia) return null;
  if (x.article_ref) return pedia.articles?.().some((a) => a.id === x.article_ref) ? x.article_ref : null;
  return x.district ? pedia.articleIdForPlace?.({ name: x.district }) ?? null : null;
}
export const wonderPedia = (x) => {
  const pedia = typeof window !== "undefined" ? window.__spbcivPedia : null;
  const id = wonderArticleId(x, pedia);
  if (!id) return null;
  return { id, title: pedia.articles?.().find((a) => a.id === id)?.title || id };
};
const PORT_TYPE = { coastal: "Морской порт", great_lakes: "Порт на озере", inland: "Речной порт" };

export const tips = {
  // DAT03: клик-хендер слоя чудес берёт helper отсюда (makeLayers({tips, app})).
  wonderArticleId,
  port(p, m) {
    const yr = p.year ?? "";
    const lines = [
      `<b>${esc(p.name)}</b> ${muted(`${esc(PORT_TYPE[p.type] || "Порт")}, ${esc(p.state || "")}`)}`,
      `#${esc(p.rank)} по тоннажу · <b>${num(p.tons)}</b> тонн (${esc(yr)})`,
    ];
    if (p.foreign != null || p.domestic != null) lines.push(`Внешний грузопоток ${num(p.foreign)} · внутренний ${num(p.domestic)}`);
    if (p.imports != null || p.exports != null) lines.push(`Импорт ${num(p.imports)} · экспорт ${num(p.exports)}`);
    lines.push(muted("Данные USACE principal ports; точка — центр портной зоны (протяжённые речные порты — приблизительно)."));
    return lines.join("<br>");
  },
  airport(a) {
    const lines = [`<b>${esc(a.id)} · ${esc(a.name)}</b> ${muted(esc([a.city, a.state].filter(Boolean).join(", ")))}`];
    lines.push(a.hub ? esc(HUB_NAME[a.hub] || a.hub) : "Грузовой аэропорт (не основной пассажирский)");
    if (a.enplanements != null) {
      let ch = "";
      if (a.enplanements_prev > 0) {
        const r = a.enplanements / a.enplanements_prev - 1;
        ch = ` (${sign(r)}${ru(Math.abs(r * 100).toFixed(1))}% к ${a.year - 1} году)`;
      }
      lines.push(`<b>${num(a.enplanements)}</b> посадок в ${esc(a.year)} году${ch}`);
    }
    if (a.cargo_lbs != null) lines.push(`Вес посадочного грузового груза ${num(a.cargo_lbs)} фунтов`);
    lines.push(muted("Данные FAA: посадки за календарный год и грузопоток."));
    return lines.join("<br>");
  },
  fort(f, m) {
    const comp = m.data.military?.components?.find((c) => c.id === f.component);
    const name = comp?.name || FORT_KINDS[fortKind(f.component)]?.name || "Оборонный объект";
    const tier = { major: "Крупный объект", base: "База", site: "Объект" }[f.tier] || "";
    const status = { act: "", semi: " · неполная активность", care: " · консервация" }[f.status] ?? "";
    const lines = [
      `<b>${esc(f.name)}</b> ${muted(esc(f.state || ""))}`,
      `${esc(name)}${f.joint ? " · объединённая база" : ""} · ${esc(tier)}${esc(status)}`,
    ];
    if (f.area_km2 != null) lines.push(`Граница объекта: ${int(f.area_km2)} км²`);
    lines.push(muted("DoD MIRTA. Размер — по площади границы: численность гарнизона не публикуется."));
    return lines.join("<br>");
  },
  range(r, m) {
    const comp = m.data.military?.components?.find((c) => c.id === r.component);
    return [
      `<b>${esc(r.name)}</b> ${muted(esc(r.state || ""))}`,
      `Ограниченная территория · ${esc(comp?.name || "")} · ${int(r.area_km2)} км²`,
      muted("Одна из 30 крупнейших границ DoD (MIRTA), наложенная на покрываемые гексы."),
    ].join("<br>");
  },
  wonder(x, m) {
    const k = WONDER_KINDS[x.kind]?.name || "Чудо";
    const rule = m.data.wonders?.rules?.find((r) => r.id === x.rule);
    const mt = x.metrics || {};
    const lines = [`<b>${esc(x.name)}</b> ${muted(esc([x.state].filter(Boolean).join("")))} `];
    if (x.kind === "university") {
      lines.push(`${esc(k)} · #${esc(x.rank)} по расходам на науку`);
      if (mt.rd_usd != null) lines.push(`НИОКР ${usd(mt.rd_usd)} (${esc(mt.year)} год)${mt.federal_usd != null ? `, ${pct(mt.federal_usd / mt.rd_usd, 0)} — федеральные средства` : ""}`);
      if (mt.enrollment != null) lines.push(`${int(mt.enrollment)} студентов (за 12 месяцев, ${esc(mt.enrollment_year)} год)`);
    } else if (x.curated) {
      lines.push(`${esc(k)} · отобрано вручную (не по рангам данных)`);
      if (mt.visits != null) lines.push(`${num(mt.visits)} посещений отдыха (${esc(mt.year)} год)`);
      if (mt.designated) lines.push(`Памятник национального значения с ${esc(mt.designated)} года`);
    } else {
      lines.push(`${esc(k)} · #${esc(x.rank)} по посещениям${mt.unit_type ? ` среди категорий «${esc(mt.unit_type === "National Park" ? "национальные парки" : "прочие парковые единицы")}»` : ""}`);
      if (mt.visits != null) lines.push(`<b>${num(mt.visits)}</b> посещений (${esc(mt.year)} год)${mt.visits_of ? ` ${muted(`(${esc(mt.visits_of)})`)}` : ""}`);
      if (mt.area_km2 != null) lines.push(`${int(mt.area_km2)} км²`);
    }
    if (rule?.text) lines.push(muted(esc(rule.text)));
    // DAT03 (V0.8 WONDERLINK): ссылка карточки чуда в Цивилопедию. article_ref —
    // явная связь «в статье есть содержательный текст об объекте» (валидируется
    // tests/test_wonderlink_v08.py против districts.json); иначе — статья района
    // lookup'ом по title/aliases (тот же механизм, что articleButton в City View).
    const art = wonderPedia(x);
    if (art) lines.push(`${muted("В Цивилопедии")} <b>${esc(art.title)}</b> ${muted("· клик по маркеру — открыть")}`);
    return lines.join("<br>");
  },
  route(rt, m) {
    const r = rt.route;
    const t = m.data.trade || {};
    const a = rt.a?.short || rt.a?.name || r.a, b = rt.b?.short || rt.b?.name || r.b;
    const modes = Object.entries(r.modes || {}).filter(([, v]) => v >= 0.05).sort((p, q) => q[1] - p[1])
      .map(([k, v]) => `${esc(MODE_STYLE[k]?.label || k)} ${Math.round(v * 100)}%`).join(" · ");
    const com = t.commodities?.[r.top_commodity];
    const lines = [
      `<b>${esc(a)} ⇄ ${esc(b)}</b> ${muted(`торговый маршрут #${esc(r.rank)}`)}`,
      `Грузооборот <b>${usd(r.value_musd * 1e6)}</b> в год, ${num(r.tons_k * 1e3)} тонн (оценка FAF ${esc(t.year ?? "")})`,
    ];
    if (modes) lines.push(modes);
    if (com) lines.push(`Основной груз: ${esc(com)}`);
    lines.push(muted("Сумма в обе стороны. Дуга между крупнейшими городами зон — условность: FAF фиксирует начало и конец перевозки, а не трассу."));
    return lines.join("<br>");
  },
};
