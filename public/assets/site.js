"use strict";

const $ = (selector) => document.querySelector(selector);

const games = {
  dota2: { label: "Dota 2", short: "Dota 2", snapshot: "Ficha de Valve" },
  mlbb: { label: "Mobile Legends: Bang Bang", short: "MLBB", snapshot: "Datos históricos de 2022" }
};

const fields = {
  hp: { label: "Vida", short: "Vida" },
  mana: { label: "Maná", short: "Maná" },
  attack: { label: "Ataque", short: "Atq." },
  move_speed: { label: "Velocidad", short: "Vel." }
};

const roleNames = {
  Assassin: "Asesino", Carry: "Carry", Disabler: "Control", Durable: "Resistente",
  Escape: "Escape", Fighter: "Luchador", Initiator: "Iniciador", Jungler: "Jungla",
  Mage: "Mago", Marksman: "Tirador", Nuker: "Daño explosivo", Pusher: "Empuje",
  Support: "Soporte", Tank: "Tanque"
};

const featured = ["Juggernaut", "Miya", "Crystal Maiden", "Belerick", "Pudge", "Layla", "Anti-Mage", "Angela"];
const number = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 3 });
const percent = new Intl.NumberFormat("es-PE", { style: "percent", maximumFractionDigits: 1 });
const pageSize = 8;

let heroes = [];
let models = {};
let shown = pageSize;
let gameFilter = "all";
let selectedHero = null;
let treeNodes = new Map();

function element(tag, className, value) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (value !== undefined) result.textContent = value;
  return result;
}

function fetchJSON(path) {
  return fetch(path).then((response) => {
    if (!response.ok) throw new Error("HTTP " + response.status + " en " + path);
    return response.json();
  });
}

function slug(value) {
  return value.toLocaleLowerCase("es")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function heroKey(hero) {
  return hero.game + ":" + hero.name;
}

function safeSource(value) {
  const url = new URL(value, document.baseURI);
  return url.protocol === "https:" ? url.href : null;
}

function portraitFor(hero) {
  if (hero.image) return safeSource(hero.image);
  if (hero.game === "mlbb") {
    return "https://raw.githubusercontent.com/nooryoosuf/mlbb-codex/main/public/splash/" + slug(hero.name) + ".webp";
  }
  return null;
}

function actionArrow() {
  const arrow = element("span", "card-action-arrow", " ↗");
  arrow.setAttribute("aria-hidden", "true");
  return arrow;
}

function cardFor(hero) {
  const card = element("article", "hero-card");
  card.dataset.game = hero.game;

  const portrait = element("div", "card-portrait");
  const initials = hero.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("");
  const textPortrait = element("span", "portrait-fallback", initials);
  textPortrait.setAttribute("aria-hidden", "true");
  portrait.append(textPortrait);

  const url = portraitFor(hero);
  if (url) {
    const image = document.createElement("img");
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => { image.hidden = true; }, { once: true });
    image.src = url;
    portrait.append(image);
  }

  const gameTag = element("span", "game-tag", games[hero.game].short);
  gameTag.title = games[hero.game].label;
  portrait.append(gameTag);

  const details = element("div", "card-content");
  const title = element("div", "card-title");
  title.append(element("h3", null, hero.name), element("span", "role-badge", hero.target));
  details.append(title);

  const roles = hero.roles.split("|").map((role) => roleNames[role] || role).join(" · ");
  details.append(element("p", "card-role", roles));

  const stats = element("dl", "card-stats");
  for (const [key, field] of Object.entries(fields)) {
    const item = element("div");
    const label = element("dt", null, field.short);
    label.title = field.label;
    item.append(label, element("dd", null, number.format(hero[key])));
    stats.append(item);
  }
  details.append(stats);

  const actions = element("div", "card-actions");
  const modelButton = element("button", null, "Probar en árbol");
  modelButton.append(actionArrow());
  modelButton.type = "button";
  modelButton.setAttribute("aria-label", "Probar " + hero.name + " en el árbol");
  modelButton.addEventListener("click", () => {
    $("#model-game").value = hero.game;
    populateLab(hero);
    window.location.hash = "laboratorio";
    $("#model-hero").focus({ preventScroll: true });
  });
  const source = element("a", null, "Fuente");
  source.append(actionArrow());
  source.href = safeSource(hero.source);
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  source.setAttribute("aria-label", "Fuente de datos de " + hero.name + ". " + games[hero.game].snapshot);
  actions.append(modelButton, source);
  details.append(actions);
  card.append(portrait, details);
  return card;
}

function renderCatalog() {
  const query = slug($("#search-hero").value);
  const role = $("#filter-role").value;
  const matches = heroes.filter((hero) => {
    return (gameFilter === "all" || hero.game === gameFilter)
      && (role === "all" || hero.target === role)
      && (!query || slug(hero.name).includes(query));
  });
  const list = matches.slice(0, shown).map(cardFor);
  $("#hero-grid").replaceChildren(...list);
  if (matches.length === 0) {
    $("#hero-grid").append(element("p", "no-results", "No encontramos héroes con estos filtros."));
  }
  const range = matches.length === 1 ? "1 héroe" : number.format(matches.length) + " héroes";
  const dataset = gameFilter === "mlbb" ? " · Datos históricos de 2022" : "";
  $("#catalog-status").textContent = "Mostrando " + number.format(list.length) + " de " + range + dataset;
  $("#more-heroes").hidden = matches.length <= shown;
}

function catalogReset() {
  shown = pageSize;
  renderCatalog();
}

function option(value, label) {
  const result = document.createElement("option");
  result.value = value;
  result.textContent = label;
  return result;
}

function inputFor(feature) {
  const field = element("label", "field");
  const label = element("span", null, feature.label);
  const input = document.createElement("input");
  input.type = "number";
  input.name = feature.key;
  input.id = "feature-" + feature.key;
  input.min = feature.min;
  input.max = feature.max;
  input.step = feature.step || "any";
  input.required = true;
  field.append(label, input);
  return field;
}

function currentModel() {
  return models[$("#model-game").value];
}

function populateLab(hero) {
  const game = $("#model-game").value;
  const candidates = heroes.filter((row) => row.game === game).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const dropdown = $("#model-hero");
  dropdown.replaceChildren(option("custom", "Valores personalizados"), ...candidates.map((row) => option(heroKey(row), row.name)));
  const preferred = game === "dota2" ? "Juggernaut" : "Miya";
  const chosen = hero || candidates.find((row) => row.name === preferred) || candidates[0];

  const model = currentModel();
  $("#feature-inputs").replaceChildren(...model.features.map(inputFor));
  renderTree(model);
  renderMetrics(model);
  loadHero(chosen);
}

function loadHero(hero) {
  selectedHero = hero;
  $("#model-hero").value = heroKey(hero);
  for (const feature of currentModel().features) {
    $("#feature-" + feature.key).value = hero[feature.key];
  }
  predict();
}

function featureName(key, model) {
  return model.features.find((feature) => feature.key === key)?.label || key;
}

function drawBranch(node, model, edge) {
  const li = element("li");
  const isLeaf = !node.feature;
  const label = isLeaf ? node.prediction : featureName(node.feature, model) + " ≤ " + number.format(node.threshold);
  const box = element("div", isLeaf ? "tree-node is-leaf" : "tree-node");
  const top = edge ? edge + " · " + node.samples : node.samples + " en el nodo raíz";
  box.append(element("span", null, label), element("small", null, top));
  if (Array.isArray(node.counts)) {
    box.title = model.classes.map((name, index) => name + ": " + node.counts[index]).join(" · ");
  }
  li.append(box);
  treeNodes.set(node.id, { li, box });

  if (!isLeaf) {
    const branches = element("ul");
    branches.append(drawBranch(node.left, model, "Sí"), drawBranch(node.right, model, "No"));
    li.append(branches);
  }
  return li;
}

function renderTree(model) {
  treeNodes = new Map();
  const root = element("ul");
  root.append(drawBranch(model.tree, model));
  $("#tree-diagram").replaceChildren(root);
}

function renderMetrics(model) {
  const metrics = model.metrics;
  const facts = [
    ["Entrenamiento", number.format(metrics.train)],
    ["Prueba", number.format(metrics.test)],
    ["Exactitud", percent.format(metrics.accuracy)],
    ["Clase mayoritaria", percent.format(metrics.baseline)]
  ];
  const summaries = facts.map(([label, value]) => {
    const item = element("span", null, label + " ");
    item.append(element("strong", null, value));
    return item;
  });
  $("#model-metrics").replaceChildren(...summaries);
}

function predict() {
  const form = $("#predict-form");
  if (!form.reportValidity()) return;
  const model = currentModel();
  const values = Object.fromEntries(model.features.map(({ key }) => [key, $("#feature-" + key).valueAsNumber]));
  const path = [];
  const active = new Set();
  let node = model.tree;
  while (node.feature) {
    active.add(node.id);
    const value = values[node.feature];
    const takeLeft = value <= node.threshold;
    const label = featureName(node.feature, model);
    const comparison = number.format(value) + " ≤ " + number.format(node.threshold);
    path.push(element("li", null, label + " · " + comparison + " → " + (takeLeft ? "Sí" : "No")));
    node = takeLeft ? node.left : node.right;
  }
  active.add(node.id);
  path.push(element("li", null, "Hoja " + node.id + " · " + node.prediction));
  $("#prediction").textContent = node.prediction;
  const observation = selectedHero ? selectedHero.name + " · Clase registrada: " + selectedHero.target + "." : "Valores personalizados.";
  const evidence = node.counts[model.classes.indexOf(node.prediction)];
  $("#prediction-detail").textContent = observation + " En esta hoja, " + evidence + " de " + node.samples + " héroes de entrenamiento pertenecen a la clase predicha.";
  $("#prediction-path").replaceChildren(...path);
  for (const [id, marker] of treeNodes) {
    marker.li.classList.toggle("on-route", active.has(id));
    marker.box.classList.toggle("is-route", active.has(id));
  }
}

function connectInteractiveControls() {
  $("#catalog-games").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-game]");
    if (!button) return;
    gameFilter = button.dataset.game;
    for (const gameButton of $("#catalog-games").querySelectorAll("button")) {
      gameButton.setAttribute("aria-pressed", String(gameButton === button));
    }
    catalogReset();
  });
  $("#search-hero").addEventListener("input", catalogReset);
  $("#filter-role").addEventListener("change", catalogReset);
  $("#more-heroes").addEventListener("click", () => {
    shown += pageSize;
    renderCatalog();
  });
  $("#model-game").addEventListener("change", () => populateLab());
  $("#model-hero").addEventListener("change", (event) => {
    const row = heroes.find((hero) => heroKey(hero) === event.target.value);
    if (row) loadHero(row);
    else {
      selectedHero = null;
      predict();
    }
  });
  $("#feature-inputs").addEventListener("input", () => {
    selectedHero = null;
    $("#model-hero").value = "custom";
    $("#prediction-detail").textContent = "Entradas modificadas. Ejecuta el árbol para actualizar la predicción.";
  });
  $("#predict-form").addEventListener("submit", (event) => {
    event.preventDefault();
    predict();
  });
}

function initializeTrailerButtons() {
  for (const frame of document.querySelectorAll(".video-frame")) {
    const button = frame.querySelector(".video-play");
    button.addEventListener("click", () => {
      const iframe = document.createElement("iframe");
      iframe.title = frame.dataset.title;
      iframe.src = "https://www.youtube-nocookie.com/embed/" + frame.dataset.video + "?autoplay=1&rel=0";
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      frame.replaceChildren(iframe);
      iframe.focus();
    }, { once: true });
  }
}

function initializeMotion() {
  const button = $("#motion-toggle");
  const stage = $(".hero");
  const video = $(".dota-render");
  const poster = $(".dota-poster");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reduced.matches;
  let inView = true;

  function updatePlayback() {
    if (paused || !inView || document.hidden) {
      video.pause();
      return;
    }
    if (!video.hasAttribute("src")) video.src = video.dataset.src;
    video.play().catch(() => {});
  }

  function syncMotion() {
    const label = paused ? "Reanudar animación" : "Pausar animación";
    document.body.classList.toggle("motion-paused", paused);
    button.setAttribute("aria-pressed", String(paused));
    button.setAttribute("aria-label", label);
    button.title = label;
    button.querySelector(".motion-label").textContent = label;
    button.querySelector("[aria-hidden]").textContent = paused ? "▶" : "Ⅱ";
    updatePlayback();
  }

  video.addEventListener("playing", () => {
    video.classList.add("is-playing");
    poster.classList.add("is-playing");
  });
  video.addEventListener("error", () => {
    video.classList.remove("is-playing");
    poster.classList.remove("is-playing");
  });
  button.addEventListener("click", () => {
    paused = !paused;
    syncMotion();
  });
  reduced.addEventListener("change", () => {
    paused = reduced.matches;
    syncMotion();
  });
  document.addEventListener("visibilitychange", updatePlayback);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      updatePlayback();
    });
    observer.observe(stage);
  }
  syncMotion();
}

async function main() {
  initializeMotion();
  initializeTrailerButtons();

  try {
    [heroes, models] = await Promise.all([fetchJSON("./data/heroes.json"), fetchJSON("./data/tree.json")]);
    heroes.sort((a, b) => {
      const priority = (hero) => featured.includes(hero.name) ? featured.indexOf(hero.name) : featured.length;
      return priority(a) - priority(b) || a.name.localeCompare(b.name, "es");
    });
    $("#total-heroes").textContent = number.format(heroes.length);
    const roles = [...new Set(heroes.map((hero) => hero.target))].sort();
    $("#filter-role").append(...roles.map((role) => option(role, role)));
    connectInteractiveControls();
    renderCatalog();
    populateLab();
    $("#predict-button").disabled = false;
  } catch (error) {
    console.error(error);
    const message = window.location.protocol === "file:"
      ? "Abre el sitio desde el servidor local o desde Render para cargar el catálogo."
      : "No se pudieron cargar los datos. Recarga la página para volver a intentarlo.";
    $("#catalog-status").textContent = message;
    $("#prediction").textContent = "Datos sin cargar";
    $("#prediction-detail").textContent = message;
  }
}

main();

