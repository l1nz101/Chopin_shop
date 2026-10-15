// Page d'accueil : catalogue avec filtres, recherche, tri et pagination.
// L'état des filtres est reflété dans l'URL (?category=bagues&sort=price_asc…)
// pour que l'on puisse partager un lien ou revenir en arrière.
import "./cart.js";
import { CONFIG } from "./config.js";
import { api, html, render, formatPrice, toMinorUnits, fromMinorUnits, imageUrl, stockBadge, debounce } from "./utils.js";

const $ = (sel) => document.querySelector(sel);
const grid = $("#product-grid");
const info = $("#results-info");
const pagination = $("#pagination");

document.querySelectorAll("[data-currency]").forEach((el) => { el.textContent = CONFIG.CURRENCY; });

// ---------- État initial depuis l'URL ----------
const params = new URLSearchParams(location.search);
const state = {
  category: params.get("category") || "",
  material: params.get("material") || "",
  min: params.get("min") || "",       // en plus petite unité
  max: params.get("max") || "",
  q: params.get("q") || "",
  sort: params.get("sort") || "new",
  page: Number(params.get("page")) || 1,
};

$("#search").value = state.q;
$("#sort").value = ["new", "price_asc", "price_desc"].includes(state.sort) ? state.sort : "new";
if (state.min) $("#price-min").value = fromMinorUnits(Number(state.min));
if (state.max) $("#price-max").value = fromMinorUnits(Number(state.max));

let meta = { categories: [], materials: [] };

// ---------- Filtres (puces) ----------
function renderChips() {
  render($("#filter-category"), [
    chip("category", "", "Toutes"),
    meta.categories.map((c) => chip("category", c.slug, c.label)),
  ]);
  render($("#filter-material"), [
    chip("material", "", "Tous"),
    meta.materials.map((m) => chip("material", m, m)),
  ]);
}
function chip(key, value, label) {
  return html`<button type="button" class="chip" data-key="${key}" data-value="${value}" aria-pressed="${String(state[key] === value)}">${label}</button>`;
}

$("#filters").addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (!btn) return;
  state[btn.dataset.key] = btn.dataset.value;
  state.page = 1;
  renderChips();
  load();
});

// ---------- Recherche, tri, prix ----------
$("#search").addEventListener("input", debounce((e) => {
  state.q = e.target.value.trim();
  state.page = 1;
  load();
}, 350));

$("#sort").addEventListener("change", (e) => {
  state.sort = e.target.value;
  state.page = 1;
  load();
});

const onPrice = debounce(() => {
  const min = $("#price-min").value === "" ? null : toMinorUnits($("#price-min").value);
  const max = $("#price-max").value === "" ? null : toMinorUnits($("#price-max").value);
  state.min = min === null ? "" : String(min);
  state.max = max === null ? "" : String(max);
  state.page = 1;
  load();
}, 500);
$("#price-min").addEventListener("input", onPrice);
$("#price-max").addEventListener("input", onPrice);

$("#filters-reset").addEventListener("click", () => {
  Object.assign(state, { category: "", material: "", min: "", max: "", q: "", page: 1 });
  $("#search").value = "";
  $("#price-min").value = "";
  $("#price-max").value = "";
  renderChips();
  load();
});

// Bouton "Filtres" (mobile) : affiche / masque le panneau
$("#filters-toggle").addEventListener("click", (e) => {
  const panel = $("#filters");
  panel.hidden = !panel.hidden;
  e.currentTarget.setAttribute("aria-expanded", String(!panel.hidden));
});

// ---------- Pagination ----------
pagination.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-page]");
  if (!btn) return;
  state.page = Number(btn.dataset.page);
  load();
  window.scrollTo({ top: $(".shop").offsetTop - 80, behavior: "smooth" });
});

// ---------- Chargement des produits ----------
let requestId = 0;

async function load() {
  // Met à jour l'URL sans recharger la page
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) {
    if (v && !(k === "sort" && v === "new") && !(k === "page" && v === 1)) qs.set(k, v);
  }
  history.replaceState(null, "", qs.toString() ? `?${qs}` : location.pathname);

  const current = ++requestId;
  if (!grid.children.length) {
    render(grid, Array.from({ length: 6 }, () => html`<div class="skeleton skeleton-card"></div>`));
  }

  try {
    const apiQs = new URLSearchParams(qs);
    if (!apiQs.has("sort")) apiQs.set("sort", state.sort);
    const data = await api(`/api/products?${apiQs}`);
    if (current !== requestId) return; // une requête plus récente est en cours
    renderProducts(data);
  } catch (err) {
    if (current !== requestId) return;
    render(grid, "");
    info.textContent = "Impossible de charger les produits. Réessayez dans un instant.";
    console.error(err);
  }
}

function renderProducts({ items, total, page, pages }) {
  info.textContent = total === 0 ? "" : `${total} bijou${total > 1 ? "x" : ""}`;

  if (items.length === 0) {
    render(grid, html`<div class="empty-state" style="grid-column: 1 / -1">
      <h2>Aucun bijou trouvé</h2>
      <p>Essayez d'élargir la recherche ou de retirer un filtre.</p>
    </div>`);
    render(pagination, "");
    return;
  }

  const categoryLabel = (slug) => meta.categories.find((c) => c.slug === slug)?.label || "";

  render(grid, items.map((p) => html`
    <a class="product-card ${p.stock <= 0 ? "is-out" : ""}" href="/produit?id=${p.id}">
      <div class="thumb">
        <img src="${imageUrl(p.image, "thumb")}" alt="${p.name}" loading="lazy" width="400" height="400">
        ${stockBadge(p.stock)}
      </div>
      <div class="body">
        <span class="meta">${categoryLabel(p.category)}${p.material ? ` · ${p.material}` : ""}</span>
        <span class="name">${p.name}</span>
        <span class="price">${formatPrice(p.price)}</span>
      </div>
    </a>`));

  render(pagination, pages > 1 ? html`
    <button class="btn btn-ghost" type="button" data-page="${page - 1}" ${page <= 1 ? html`disabled` : ""}>Précédent</button>
    <span>Page ${page} / ${pages}</span>
    <button class="btn btn-ghost" type="button" data-page="${page + 1}" ${page >= pages ? html`disabled` : ""}>Suivant</button>` : "");
}

// ---------- Démarrage ----------
(async () => {
  try {
    meta = await api("/api/meta");
  } catch (err) {
    console.error(err);
  }
  renderChips();
  load();
})();
