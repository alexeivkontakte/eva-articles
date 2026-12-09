// V07 §2.2: три режима обзора (Регион / Город / Локальный) — географический режим камеры.
//
// Это НЕ художественный LOD спрайтов (render/art/lod.js) и НЕ игровые режимы (app/api.js createModes):
// режим описывает, какая география в фокусе, и влияет только на индикатор UI и приоритет подсказок.
// Ключ режима — относительный зум q = cam.scale / cam.fitScale (1.0 = домашний вид, весь СПб и северный
// коридор; URL zoom levels считаются от той же величины). q не зависит от размера окна и дока.
//
// Пороги (см. docs/adr/ADR-005-review-modes.md): видимая ширина кадра ≈ 183.2/q км (bounding box мира
// 173.2 км + поле сетки), поэтому:
//   q >= 3.5  -> Город       (кадр ≲ 52 км: админрайоны и основная застройка)
//   q >= 24   -> Локальный   (кадр ≲ 7.6 км: исторический центр, выбранный район, Рощино)
// Гистерезис −10 %: выход из режима только ниже порога входа × 0.9, иначе колесо мыши на границе
// дёргает индикатор и подписи.
//
// Табличные константы зеркалированы в tests/test_review_modes.py (тест сверяет байты).

export const REVIEW_MODES = Object.freeze({
  REGION: "region",
  CITY: "city",
  LOCAL: "local",
});

export const REVIEW_MODE_LABELS = Object.freeze({
  [REVIEW_MODES.REGION]: "Регион",
  [REVIEW_MODES.CITY]: "Город",
  [REVIEW_MODES.LOCAL]: "Локальный",
});

export const REVIEW_HYSTERESIS = 0.9; // нижняя граница мёртвой полосы: вход q, выход q·0.9

// Пороги входа при приближении (q = scale / fitScale). Выход — на 10 % ниже того же порога.
export const REVIEW_ENTER_Q = Object.freeze({
  [REVIEW_MODES.CITY]: 3.5,
  [REVIEW_MODES.LOCAL]: 24,
});

/** Режим «с нуля» (без учёта предыдущего): при зуме q. Спорная граница трактуется в пользу более близкого вида. */
export function reviewModeFor(q) {
  if (!(q > 0)) return REVIEW_MODES.REGION;
  if (q >= REVIEW_ENTER_Q[REVIEW_MODES.LOCAL]) return REVIEW_MODES.LOCAL;
  if (q >= REVIEW_ENTER_Q[REVIEW_MODES.CITY]) return REVIEW_MODES.CITY;
  return REVIEW_MODES.REGION;
}

/**
 * Режим с гистерезисом: из prev режим меняется при приближении не раньше ENTER_Q, а при отдалении
 * не раньше ENTER_Q·REVIEW_HYSTERESIS. Внутри мёртвой полосы prev сохраняется.
 */
export function reviewModeWithHysteresis(prev, q) {
  const bare = reviewModeFor(q);
  if (bare === prev) return prev ?? bare;
  if (!prev) return bare;
  const order = [REVIEW_MODES.REGION, REVIEW_MODES.CITY, REVIEW_MODES.LOCAL];
  const movingIn = order.indexOf(bare) > order.indexOf(prev);
  if (movingIn) return bare; // вход уже обеспечен порогом reviewModeFor
  const exitQ = REVIEW_ENTER_Q[prev] * REVIEW_HYSTERESIS; // выход из prev при отдалении
  return q < exitQ ? bare : prev;
}

/** Трекер режима камеры: update(q) возвращает новый режим при смене (иначе null). */
export function createReviewModeTracker() {
  let mode = null;
  return {
    get mode() { return mode; },
    update(q) {
      const next = reviewModeWithHysteresis(mode, q);
      if (next === mode) return null;
      mode = next;
      return next;
    },
    reset() { mode = null; },
  };
}
