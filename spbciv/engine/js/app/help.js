// Keyboard & mouse cheat-sheet.
import { icon } from "../ui/icon.js";

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const MOD = isMac ? "⌘" : "Ctrl";

const ROWS = [
  ["Перемещение", [
    [["Тянуть", "←↑→↓", "WASD"], "Панорама карты"],
    [["Колесо", "+", "–"], "Приблизить и отдалить"],
    [["Двойной клик"], "Приблизить это место"],
    [["Два пальца"], "Щипок — зум, тянуть — панорама (сенсор)"],
    [["Мини-карта"], "Клик или тянуть — перелёт"],
  ]],
  ["Исследование", [
    [["Клик по городу"], "Открыть карточку города"],
    [["Клик по суше"], "Открыть район"],
    [["/", `${MOD} K`], "Поиск городов и районов"],
    [["L", "Shift L"], "Следующая / предыдущая линза"],
    [["Легенда"], "Наведите или тяните шкалу — оставится только этот диапазон"],
    [["R"], "Показать или скрыть ресурсы"],
  ]],
  ["Панели", [
    [["?"], "Эта справка"],
    [["Esc"], "Закрыть справку, поиск, Альманах, затем панель"],
  ]],
];

export function initHelp() {
  const modal = document.getElementById("help");
  if (!modal) return { open() {}, close() {}, get isOpen() { return false; } };
  const card = modal.querySelector(".help-card");
  let restore = null;
  card.innerHTML = `
    <button class="icon-btn help-close" data-close aria-label="Закрыть справку">${icon("close", "✕", { size: 13 })}</button>
    <h2 id="help-title">${icon("help", "?", { size: 22 })}<span>Управление</span></h2>
    <div class="help-cols">${ROWS.map(([title, rows]) => `
      <section><h3>${title}</h3>${rows.map(([keys, what]) => `
        <div class="help-row"><span class="keys">${keys.map((k) => `<kbd>${k}</kbd>`).join("")}</span><span>${what}</span></div>`).join("")}
      </section>`).join("")}</div>
    <p class="help-foot">Каждое число восходит к открытым данным: источники — в <b>Альманахе</b>.
      Ссылка в адресной строке всегда открывает этот же вид. Ещё: <a href="about.html">О проекте</a> (авторство и лицензии).</p>`;

  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    if (restore && document.contains(restore)) restore.focus();
    restore = null;
  };
  modal.addEventListener("click", (e) => {
    if (e.target === modal || e.target.closest("[data-close]")) close();
  });
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    e.preventDefault(); // the only focusable control is the close button
    card.querySelector("[data-close]").focus();
  });

  return {
    open() {
      if (!modal.hidden) return;
      restore = document.activeElement;
      modal.hidden = false;
      card.querySelector("[data-close]").focus();
    },
    close,
    toggle() { modal.hidden ? this.open() : close(); },
    get isOpen() { return !modal.hidden; },
  };
}
