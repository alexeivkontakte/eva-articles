// Number formatting for the advisor kit, built on web/js/format.js.
// Formats follow lenses.json / counties.json: int | usd | pct (0..1 fraction) | float | minutes | years | km2 | text,
// plus a few of our own: money (compact ₽), signed (signed %), lq (×1.23), mw, count, ratio (×4.2).
// «usd» — машинный ключ формата в данных; печатается ₽ (см. docs/v05/DATA_AUDIT.md §8).
import { compact, dollars, int, money, pct } from "../../../format.js";
import { fin } from "./util.js";

export { compact, dollars, int, money, pct };

const ru = (s) => s.replace(".", ",");

export const signedPct = (g, d = 1) => (fin(g) ? `${g >= 0 ? "+" : "−"}${ru(Math.abs(g * 100).toFixed(d))}%` : "–");

// Counts to three significant figures (1,12 млн vs 1,11 млн rather than 1,1 млн twice).
export function count3(n) {
  if (!fin(n)) return "–";
  const a = Math.abs(n);
  const sig = (d, unit) => ru((n / d).toFixed(a / d >= 100 ? 0 : a / d >= 10 ? 1 : 2)) + " " + unit;
  if (a >= 1e12) return sig(1e12, "трлн");
  if (a >= 1e9) return sig(1e9, "млрд");
  if (a >= 1e6) return sig(1e6, "млн");
  if (a >= 1e4) return sig(1e3, "тыс.");
  return int(n);
}

export const mw = (v) => (fin(v) ? (Math.abs(v) >= 10000 ? `${ru((v / 1000).toFixed(v >= 1e5 ? 0 : 1))} ГВт` : `${int(v)} МВт`) : "–");

/** Full-ish text for a value in a given format (tables, tooltips). */
export function fmtValue(format, v, unit) {
  if (format === "text") return v == null || v === "" ? "–" : String(v);
  if (!fin(v)) return "–";
  switch (format) {
    case "int": case "count": return Math.abs(v) >= 1e6 ? count3(v) : int(v);
    case "usd": return Math.abs(v) >= 1e6 ? money(v) : dollars(v);
    case "money": return money(v);
    case "pct": return pct(v);
    case "signed": return signedPct(v);
    case "lq": return `×${ru(v.toFixed(2))}`;
    case "ratio": return `×${ru(v.toFixed(1))}`;
    case "minutes": return `${ru(v.toFixed(1))} мин`;
    case "years": return `${ru(v.toFixed(1))} г.`;
    case "km2": return `${int(v)} км²`;
    case "mw": return mw(v);
    case "float": return Math.abs(v) >= 100 ? int(v) : Math.abs(v) >= 10 ? ru(v.toFixed(1)) : ru(v.toFixed(2));
    default:
      if (unit === "MW") return mw(v);
      return Math.abs(v) >= 1e4 ? count3(v) : Math.abs(v) >= 100 ? int(v) : ru(v.toFixed(2));
  }
}

/** Compact text for a table cell, so numbers fit narrow columns: ₽121 тыс., 9,4 млн, +2,1%, 12,3%, 4 210 км². */
export function fmtCell(format, v, unit) {
  if (format === "text") return v == null || v === "" ? "–" : String(v);
  if (!fin(v)) return "–";
  const a = Math.abs(v);
  switch (format) {
    case "int": case "count": return a >= 1e4 ? count3(v) : int(v);
    case "usd": return a >= 1e4 ? `₽${count3(v)}` : dollars(v);
    case "money": return money(v);
    case "km2": return a >= 1e5 ? `${count3(v)} км²` : `${int(v)} км²`;
    case "float": return a >= 1e4 ? count3(v) : fmtValue(format, v, unit);
    default: return fmtValue(format, v, unit);
  }
}

/** Short text for axis ticks and chips. */
export function fmtShort(format, v) {
  if (!fin(v)) return "–";
  switch (format) {
    case "usd": case "money": return money(v);
    case "pct": return `${ru(+(v * 100).toFixed(Math.abs(v) < 0.1 && v !== 0 ? 1 : 0))}%`;
    case "signed": return `${v > 0 ? "+" : v < 0 ? "−" : ""}${ru(+Math.abs(v * 100).toFixed(1))}%`;
    case "lq": case "ratio": return `×${ru(+v.toFixed(1))}`;
    case "mw": return mw(v);
    case "minutes": case "years": return String(+v.toFixed(0));
    default: return Math.abs(v) >= 1000 ? compact(v) : String(+v.toPrecision(3));
  }
}

/** Parse "1,5 млн", "250 тыс.", "12%", "₽80 тыс.", "-3%" into a number in the field's units (pct → fraction). */
const SUFFIX_MULT = { "тыс": 1e3, "тыс.": 1e3, "к": 1e3, "млн": 1e6, "м": 1e6, "млрд": 1e9, "б": 1e9, "трлн": 1e12, "т": 1e12 };
export function parseNum(text, format) {
  if (text == null) return null;
  let s = String(text).trim().replace(/[₽$,\s\u00a0\u202f]/g, "").replace(/−/, "-").toLowerCase();
  if (!s) return null;
  let isPct = false;
  if (s.endsWith("%")) { isPct = true; s = s.slice(0, -1); }
  const m = /^(-?\d+(?:[.,]\d+)?)(тыс\.?|млрд|трлн|млн|[kmbt])?$/.exec(s);
  if (!m) return null;
  const num = parseFloat(m[1].replace(",", "."));
  const mult = m[2] ? SUFFIX_MULT[m[2]] ?? 1 : 1;
  let v = num * mult;
  if ((format === "pct" || format === "signed") && (isPct || Math.abs(v) > 1)) v /= 100;
  return v;
}
