// Линза «Без подписей» + единый per-frame декластер подписей карты (SPEC_V07 §4).
//
// Флаг labelsHidden()/setLabelsHidden() — глобальный выключатель текстовых подписей:
// каждый отрисовщик текста карты спрашивает labelsHidden() и пропускает текст, не трогая
// графику (точки, полигоны, плашки-иконки остаются).
//
// Реестр экраных боксов claimLabelBox([x0,y0,x1,y1]) — greedy-декластер в css-пикселях
// вьюпорта: подпись, чей бокс пересёкся с уже занятым, не рисуется (в счётчик dropped).
// Порядок вызовов = приоритет: раньше claim'уют те, что важнее (сначала пригородные
// станции n4rail, потом метро; плашки районов/города рисуются своим декластером).
// Реестр очищается каждый кадр до отрисовки баннеров (main.js → resetLabelRegistry()).
//
// Наружу: window.__labelsLens — зонд для тестов и стенда снимков (capture_rubric.py).

let hidden = false;
let boxes = [];
let stats = { drawn: 0, dropped: 0 };

export function labelsHidden() { return hidden; }
export function setLabelsHidden(v) { hidden = !!v; }

export function resetLabelRegistry() {
  boxes = [];
  stats = { drawn: 0, dropped: 0 };
}

export function claimLabelBox(b) {
  for (const p of boxes) {
    if (b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3]) {
      stats.dropped++;
      return false;
    }
  }
  boxes.push(b);
  stats.drawn++;
  return true;
}

export function labelStats() { return { ...stats }; }

window.__labelsLens = {
  labelsHidden, setLabelsHidden, resetLabelRegistry, claimLabelBox, labelStats,
};
