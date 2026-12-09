// Формат чисел для всего приложения: русские сокращения (тыс./млн/млрд/трлн), десятичная запятая,
// разделители разрядов по-русски, денежный знак «₽» (см. docs/v05/DATA_AUDIT.md §8).
const ru = (s) => s.replace(".", ",");

export function compact(n) {
  if (n == null || Number.isNaN(n)) return "–";
  const a = Math.abs(n);
  if (a >= 1e12) return ru((n / 1e12).toFixed(a >= 1e13 ? 1 : 2)) + " трлн";
  if (a >= 1e9) return ru((n / 1e9).toFixed(a >= 1e11 ? 0 : 1)) + " млрд";
  if (a >= 1e6) return ru((n / 1e6).toFixed(a >= 1e8 ? 0 : 1)) + " млн";
  if (a >= 1e3) return ru((n / 1e3).toFixed(a >= 1e5 ? 0 : 1)).replace(/,0$/, "") + " тыс.";
  return String(Math.round(n));
}

export const money = (n) => (n == null ? "–" : "₽" + compact(n));
export const dollars = (n) => (n == null ? "–" : "₽" + Math.round(n).toLocaleString("ru-RU"));
export const int = (n) => (n == null ? "–" : Math.round(n).toLocaleString("ru-RU"));
export const pct = (x, d = 1) => (x == null ? "–" : ru((x * 100).toFixed(d)) + "%");

// «usd» — машинный ключ формата в данных (lenses.json/nation.json); знак печатается ₽.
export function yieldValue(y, v) {
  return y.unit === "usd" ? money(v) : compact(v);
}

export function popShort(n) {
  if (n >= 1e7) return Math.round(n / 1e6) + " млн";
  if (n >= 1e6) return ru((n / 1e6).toFixed(1)) + " млн";
  return Math.round(n / 1e3) + " тыс.";
}

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
