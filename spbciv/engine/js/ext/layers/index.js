// Map-art extension: tile improvements (Interstates and major highways, railroads, ports, airports),
// military forts and restricted ground, wonders and protected land, and freight trade routes, each as a static layer
// drawn into the cached map (nothing animates; an idle map draws no frames), with a switch in the "Map" menu.
//
// Data: infrastructure.json, military.json, wonders.json and trade.json (loaded eagerly by main.js right after the
// first frame; app.loadData returns the same promise). A missing file (null) leaves its layers off and their switches
// harmless. Defaults: roads, rail, ports & airports, military and wonders on (roads, rail and hubs only from the region
// view in: see each layer's minRpx), trade routes off.
import { createModel } from "./model.js";
import { makeLayers } from "./layers.js";
import { tips } from "./tips.js";

const TOGGLES = [
  { id: "roads", label: "Дороги", icon: "t-road", def: true, title: "Крупные автомагистрали и шоссе (карта-арт)", layers: ["roads"] },
  { id: "rail", label: "Железные дороги", icon: "t-rail", def: true, title: "Основные и второстепенные железные дороги (карта-арт)", layers: ["rail"] },
  { id: "hubs", label: "Порты и аэропорты", icon: "d-harbor", def: true, title: "Крупные порты по грузообороту, основные и грузовые аэропорты", layers: ["hubs"] },
  { id: "military", label: "Военные объекты", icon: "m-army", def: true, title: "Военные объекты как форты, крупные полигоны как закрытые земли", layers: ["forts", "restricted", "plates"] },
  { id: "wonders", label: "Достопримечательности", icon: "w-landmark", def: true, title: "Самые посещаемые парки, ведущие вузы и памятные места", layers: ["wonders", "protected", "plates"] },
  { id: "trade", label: "Торговые пути", icon: "t-trade", def: false, title: "Крупнейшие грузовые потоки между регионами (оценки)", layers: ["trade"] },
];

export function install(app) {
  const model = createModel(app.w);
  const on = Object.fromEntries(TOGGLES.map((t) => [t.id, t.def]));
  const layers = makeLayers(model, on, { tips, app });
  for (const l of layers) app.registerStaticLayer(l);

  // Переключатель слоя регистрируется только когда его данные реально пришли: в сборке по
  // Санкт-Петербургу файлов слоёв нет — пустых режимов в интерфейсе быть не должно (указание владельца).
  const DATA_FOR = { roads: "infrastructure", rail: "infrastructure", hubs: "infrastructure", military: "military", wonders: "wonders", trade: "trade" };
  const registered = new Set();
  const hasData = (name) => {
    if (name === "infrastructure") return !!(model.net || model.ports.length || model.airports.length);
    if (name === "military") return model.installations.length > 0;
    if (name === "wonders") return model.wonders.length > 0;
    if (name === "trade") return model.routes.length > 0;
    return false;
  };
  const refresh = (name) => {
    if (!hasData(name)) return;
    for (const t of TOGGLES) {
      if (DATA_FOR[t.id] !== name || registered.has(t.id)) continue;
      registered.add(t.id);
      app.ui.addMapToggle({
        id: t.id, label: t.label, icon: t.icon, title: t.title, default: t.def,
        get: () => on[t.id],
        set: (v) => {
          on[t.id] = !!v;
          app.requestDraw();
        },
      });
    }
  };

  const apply = (name, data) => {
    model.setData(name, data);
    refresh(name);
    app.requestDraw();
  };
  for (const name of ["infrastructure", "military", "wonders", "trade"]) {
    if (app.data[name] !== undefined) apply(name, app.data[name]);
    else app.loadData(name).then((d) => apply(name, d), () => {});
  }

  // For debugging and the gallery: the model and switches.
  app.mapArt = { model, on, layers };
}
