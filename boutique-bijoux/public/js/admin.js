// =========================================================
// Panneau admin : connexion, produits, stock, commandes.
// Toutes les données passent par /api/admin/* (cookie de session HttpOnly).
// =========================================================
import { CONFIG } from "./config.js";
import { api, html, render, formatPrice, toMinorUnits, fromMinorUnits, imageUrl, toast } from "./utils.js";

const $ = (sel) => document.querySelector(sel);
const MAX_IMAGES = 8;

const state = {
  meta: { categories: [], materials: [] },
  products: [],
  orders: { items: [], counts: {}, statuses: [], page: 1, pages: 1 },
  orderFilter: "",
  orderPage: 1,
};

document.querySelectorAll("[data-currency]").forEach((el) => { el.textContent = CONFIG.CURRENCY; });
document.querySelectorAll("[data-low]").forEach((el) => { el.textContent = CONFIG.LOW_STOCK; });

// ---------- Appels API admin : une erreur 401 renvoie à l'écran de connexion ----------
async function adminApi(path, options) {
  try {
    return await api(path, options);
  } catch (err) {
    if (err.status === 401) showLogin();
    throw err;
  }
}

const categoryLabel = (slug) => state.meta.categories.find((c) => c.slug === slug)?.label || slug;

function formatDate(sqlDate) {
  // D1 renvoie "AAAA-MM-JJ HH:MM:SS" en UTC
  const d = new Date(sqlDate.replace(" ", "T") + "Z");
  return d.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

// =====================================================
// Connexion
// =====================================================
function showLogin() {
  $("#admin-view").hidden = true;
  $("#login-view").hidden = false;
  $("#login-email").focus();
}

async function showAdmin() {
  $("#login-view").hidden = true;
  $("#admin-view").hidden = false;
  try {
    state.meta = await api("/api/meta");
  } catch { /* les filtres restent vides */ }
  fillCategorySelect();
  await Promise.all([loadProducts(), loadOrders()]);
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errorBox = $("#login-error");
  const btn = e.submitter || $("#login-form button[type=submit]");
  errorBox.hidden = true;
  btn.disabled = true;
  try {
    await api("/api/admin/login", {
      method: "POST",
      body: { email: $("#login-email").value, password: $("#login-password").value },
    });
    $("#login-password").value = "";
    await showAdmin();
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.hidden = false;
  } finally {
    btn.disabled = false;
  }
});

$("#logout").addEventListener("click", async () => {
  await api("/api/admin/logout", { method: "POST" }).catch(() => {});
  showLogin();
});

// =====================================================
// Onglets
// =====================================================
document.querySelector(".tabs").addEventListener("click", (e) => {
  const tab = e.target.closest(".tab");
  if (!tab) return;
  document.querySelectorAll(".tab").forEach((t) => {
    const selected = t === tab;
    t.setAttribute("aria-selected", String(selected));
    $(`#${t.getAttribute("aria-controls")}`).hidden = !selected;
  });
  if (tab.id === "tab-orders") loadOrders();
});

// =====================================================
// Produits
// =====================================================
async function loadProducts() {
  try {
    const { items } = await adminApi("/api/admin/products");
    state.products = items;
    renderProducts();
    renderStock();
  } catch (err) {
    if (err.status !== 401) toast(err.message);
  }
}

function renderProducts() {
  const body = $("#products-body");
  if (state.products.length === 0) {
    render(body, html`<tr><td colspan="7" class="empty">Aucun produit pour l'instant. Clique sur « Ajouter un produit ».</td></tr>`);
    return;
  }
  render(body, state.products.map((p) => html`
    <tr data-id="${p.id}">
      <td class="thumb-cell"><img src="${imageUrl(p.image, "thumb")}" alt="" loading="lazy"></td>
      <td><strong>${p.name}</strong></td>
      <td>${categoryLabel(p.category)}</td>
      <td>${p.material || "—"}</td>
      <td class="num">${formatPrice(p.price)}</td>
      <td class="num">${p.stock}</td>
      <td><div class="actions">
        <a class="btn btn-ghost btn-sm" href="/produit?id=${p.id}" target="_blank" rel="noopener">Voir</a>
        <button class="btn btn-ghost btn-sm" type="button" data-action="edit">Modifier</button>
        <button class="btn btn-danger btn-sm" type="button" data-action="delete">Supprimer</button>
      </div></td>
    </tr>`));
}

$("#products-body").addEventListener("click", async (e) => {
  const action = e.target.closest("[data-action]")?.dataset.action;
  const row = e.target.closest("tr[data-id]");
  if (!action || !row) return;
  const product = state.products.find((p) => p.id === Number(row.dataset.id));
  if (!product) return;

  if (action === "edit") openProductForm(product.id);

  if (action === "delete") {
    if (!confirm(`Supprimer « ${product.name} » ?\nIl disparaîtra de la boutique (l'historique des commandes est conservé).`)) return;
    try {
      await adminApi(`/api/admin/products/${product.id}`, { method: "DELETE" });
      toast("Produit supprimé");
      loadProducts();
    } catch (err) {
      if (err.status !== 401) toast(err.message);
    }
  }
});

// =====================================================
// Stock
// =====================================================
function renderStock() {
  const lowOnly = $("#low-only").checked;
  const low = state.products.filter((p) => p.stock < CONFIG.LOW_STOCK);

  const badge = $("#low-count");
  badge.textContent = low.length;
  badge.hidden = low.length === 0;

  const list = lowOnly ? low : [...state.products].sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));
  const body = $("#stock-body");
  if (list.length === 0) {
    render(body, html`<tr><td colspan="4" class="empty">${lowOnly ? "Aucun produit en stock bas." : "Aucun produit."}</td></tr>`);
    return;
  }
  render(body, list.map((p) => html`
    <tr data-id="${p.id}" class="${p.stock <= 0 ? "row-out" : p.stock < CONFIG.LOW_STOCK ? "row-low" : ""}">
      <td><strong>${p.name}</strong></td>
      <td>${categoryLabel(p.category)}</td>
      <td class="num">
        ${p.stock <= 0 ? html`<span class="badge badge-out">Rupture</span>`
          : p.stock < CONFIG.LOW_STOCK ? html`<span class="badge badge-low">Stock bas</span>` : ""}
        ${p.stock}
      </td>
      <td><div class="stock-edit">
        <label class="sr-only" for="stock-${p.id}">Nouveau stock de ${p.name}</label>
        <input id="stock-${p.id}" class="input" type="number" min="0" step="1" value="${p.stock}">
        <button class="btn btn-primary btn-sm" type="button" data-action="save-stock">Enregistrer</button>
      </div></td>
    </tr>`));
}

$("#low-only").addEventListener("change", renderStock);

async function saveStock(row) {
  const id = Number(row.dataset.id);
  const input = row.querySelector("input");
  const stock = Number(input.value);
  if (!Number.isInteger(stock) || stock < 0) {
    toast("Le stock doit être un nombre entier positif.");
    return;
  }
  try {
    await adminApi(`/api/admin/products/${id}/stock`, { method: "PATCH", body: { stock } });
    const p = state.products.find((x) => x.id === id);
    if (p) p.stock = stock;
    toast("Stock mis à jour");
    renderStock();
    renderProducts();
  } catch (err) {
    if (err.status !== 401) toast(err.message);
  }
}

$("#stock-body").addEventListener("click", (e) => {
  if (e.target.closest("[data-action=save-stock]")) saveStock(e.target.closest("tr"));
});
$("#stock-body").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches("input")) saveStock(e.target.closest("tr"));
});

// =====================================================
// Commandes
// =====================================================
async function loadOrders() {
  try {
    const qs = new URLSearchParams({ page: state.orderPage });
    if (state.orderFilter) qs.set("status", state.orderFilter);
    state.orders = await adminApi(`/api/admin/orders?${qs}`);
    renderOrders();
  } catch (err) {
    if (err.status !== 401) toast(err.message);
  }
}

function renderOrders() {
  const { items, counts, statuses, page, pages } = state.orders;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const pending = counts.en_attente || 0;
  $("#pending-count").textContent = pending;
  $("#pending-count").hidden = pending === 0;

  render($("#status-filter"), [
    html`<button type="button" class="chip" data-status="" aria-pressed="${String(state.orderFilter === "")}">Toutes<span class="n">${total}</span></button>`,
    statuses.map((s) => html`
      <button type="button" class="chip" data-status="${s.slug}" aria-pressed="${String(state.orderFilter === s.slug)}">
        <span class="status-dot st-${s.slug}"></span>${s.label}<span class="n">${counts[s.slug] || 0}</span>
      </button>`),
  ]);

  if (items.length === 0) {
    render($("#orders-list"), html`<p class="empty-state">Aucune commande${state.orderFilter ? " avec ce statut" : ""}.</p>`);
    render($("#orders-pagination"), "");
    return;
  }

  render($("#orders-list"), items.map((o) => html`
    <article class="order-card ${o.status === "annulee" ? "is-cancelled" : ""}" data-id="${o.id}">
      <div class="order-head">
        <span class="num-cmd">${o.order_number}</span>
        <span class="date">${formatDate(o.created_at)}</span>
        <span class="total">${formatPrice(o.total)}</span>
        <label>
          <span class="sr-only">Statut de ${o.order_number}</span>
          <select class="input" data-action="status" data-current="${o.status}">
            ${statuses.map((s) => html`<option value="${s.slug}" ${s.slug === o.status ? html`selected` : ""}>${s.label}</option>`)}
          </select>
        </label>
      </div>
      <div class="order-body">
        <div>
          <h3>Client</h3>
          <p><strong>${o.first_name} ${o.last_name}</strong></p>
          <p><a class="tel" href="tel:${o.phone}">${o.phone}</a></p>
          ${o.email ? html`<p>${o.email}</p>` : ""}
        </div>
        <div>
          <h3>Livraison</h3>
          <p>${o.address}</p>
          <p>${[o.baladiya, o.wilaya].filter(Boolean).join(", ")}</p>
          <p><strong>${o.delivery_method === "office" ? "Retrait au bureau" : "À domicile"}</strong> · ${formatPrice(o.delivery_fee)}</p>
          ${o.note ? html`<p class="results-info">Note : ${o.note}</p>` : ""}
        </div>
        <div>
          <h3>Articles</h3>
          <ul class="mini-items">
            ${(o.items || []).map((it) => html`
              <li><span>${it.product_name} × ${it.quantity}</span><span>${formatPrice(it.unit_price * it.quantity)}</span></li>`)}
          </ul>
        </div>
      </div>
    </article>`));

  render($("#orders-pagination"), pages > 1 ? html`
    <button class="btn btn-ghost btn-sm" type="button" data-page="${page - 1}" ${page <= 1 ? html`disabled` : ""}>Précédent</button>
    <span>Page ${page} / ${pages}</span>
    <button class="btn btn-ghost btn-sm" type="button" data-page="${page + 1}" ${page >= pages ? html`disabled` : ""}>Suivant</button>` : "");
}

$("#status-filter").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-status]");
  if (!chip) return;
  state.orderFilter = chip.dataset.status;
  state.orderPage = 1;
  loadOrders();
});

$("#orders-pagination").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-page]");
  if (!btn) return;
  state.orderPage = Number(btn.dataset.page);
  loadOrders();
});

$("#refresh-orders").addEventListener("click", loadOrders);

$("#orders-list").addEventListener("change", async (e) => {
  const select = e.target.closest("[data-action=status]");
  if (!select) return;
  const id = Number(select.closest("[data-id]").dataset.id);
  const previous = select.dataset.current;
  const status = select.value;

  if (status === "annulee" && !confirm("Annuler cette commande ? Les articles seront remis en stock.")) {
    select.value = previous;
    return;
  }
  select.disabled = true;
  try {
    await adminApi(`/api/admin/orders/${id}/status`, { method: "PATCH", body: { status } });
    toast("Statut mis à jour");
    await loadOrders();
    // Annuler / réactiver une commande change le stock : on recharge les produits.
    if (status === "annulee" || previous === "annulee") loadProducts();
  } catch (err) {
    select.value = previous;
    if (err.status !== 401) toast(err.message);
  } finally {
    select.disabled = false;
  }
});

// =====================================================
// Formulaire produit (ajout / modification)
// =====================================================
const modal = $("#product-dialog");
const form = $("#product-form");
let editingId = null;
let images = [];        // public_id Cloudinary, dans l'ordre d'affichage
let uploadWidget = null;

function fillCategorySelect() {
  render($("#p-category"), state.meta.categories.map((c) => html`<option value="${c.slug}">${c.label}</option>`));
  render($("#materials-list"), state.meta.materials.map((m) => html`<option value="${m}"></option>`));
}

function openModal() {
  modal.hidden = false;
  document.body.classList.add("modal-open");
  $("#p-name").focus();
}
function closeModal() {
  modal.hidden = true;
  document.body.classList.remove("modal-open");
}

modal.addEventListener("click", (e) => {
  if (e.target === modal || e.target.closest("[data-close]")) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modal.hidden) closeModal();
});

$("#new-product").addEventListener("click", () => openProductForm(null));

async function openProductForm(id) {
  editingId = id;
  form.reset();
  $("#product-error").hidden = true;
  $("#product-dialog-title").textContent = id ? "Modifier le produit" : "Nouveau produit";
  images = [];

  if (id) {
    try {
      const p = await adminApi(`/api/admin/products/${id}`);
      $("#p-name").value = p.name;
      $("#p-category").value = p.category;
      $("#p-material").value = p.material;
      $("#p-price").value = fromMinorUnits(p.price);
      $("#p-stock").value = p.stock;
      $("#p-description").value = p.description;
      images = [...p.images];
    } catch (err) {
      if (err.status !== 401) toast(err.message);
      return;
    }
  } else {
    $("#p-stock").value = 1;
  }
  renderImages();
  openModal();
}

function renderImages() {
  const list = $("#p-images");
  if (images.length === 0) {
    render(list, html`<li class="empty">Aucune photo pour l'instant.</li>`);
  } else {
    render(list, images.map((img, i) => html`
      <li data-index="${i}">
        <img src="${imageUrl(img, "thumb")}" alt="Photo ${i + 1}">
        ${i === 0 ? html`<span class="main-tag">Principale</span>` : ""}
        <div class="img-tools">
          <button type="button" data-img="left" ${i === 0 ? html`disabled` : ""} aria-label="Déplacer avant">←</button>
          <button type="button" data-img="remove" aria-label="Retirer la photo">×</button>
          <button type="button" data-img="right" ${i === images.length - 1 ? html`disabled` : ""} aria-label="Déplacer après">→</button>
        </div>
      </li>`));
  }
  $("#add-images").disabled = images.length >= MAX_IMAGES;
}

$("#p-images").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-img]");
  if (!btn) return;
  const i = Number(btn.closest("li").dataset.index);
  const action = btn.dataset.img;
  if (action === "remove") images.splice(i, 1);
  if (action === "left" && i > 0) [images[i - 1], images[i]] = [images[i], images[i - 1]];
  if (action === "right" && i < images.length - 1) [images[i + 1], images[i]] = [images[i], images[i + 1]];
  renderImages();
});

// Widget Cloudinary (upload non signé avec le preset défini dans js/config.js)
$("#add-images").addEventListener("click", () => {
  if (CONFIG.CLOUDINARY_CLOUD_NAME === "TON_CLOUD_NAME") {
    toast("Renseigne ton Cloud name Cloudinary dans public/js/config.js.");
    return;
  }
  if (!window.cloudinary) {
    toast("Le module d'upload Cloudinary n'est pas encore chargé. Réessaie dans un instant.");
    return;
  }
  uploadWidget?.destroy?.();
  uploadWidget = window.cloudinary.createUploadWidget(
    {
      cloudName: CONFIG.CLOUDINARY_CLOUD_NAME,
      uploadPreset: CONFIG.CLOUDINARY_UPLOAD_PRESET,
      sources: ["local", "camera"],
      multiple: true,
      maxFiles: MAX_IMAGES - images.length,
      maxFileSize: 5_000_000,                       // 5 Mo
      clientAllowedFormats: ["jpg", "jpeg", "png", "webp"],
      language: "fr",
    },
    (error, result) => {
      if (error) {
        toast("Échec de l'envoi d'une photo.");
        console.error(error);
        return;
      }
      if (result?.event === "success" && images.length < MAX_IMAGES) {
        images.push(result.info.public_id);
        renderImages();
      }
    }
  );
  uploadWidget.open();
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const errorBox = $("#product-error");
  errorBox.hidden = true;

  const price = toMinorUnits($("#p-price").value);
  const stock = Number($("#p-stock").value);
  const data = {
    name: $("#p-name").value.trim(),
    category: $("#p-category").value,
    material: $("#p-material").value.trim(),
    price,
    stock,
    description: $("#p-description").value.trim(),
    images,
  };

  const problem =
    !data.name ? "Le nom est obligatoire."
    : $("#p-price").value === "" || price === null ? "Indique un prix valide."
    : $("#p-stock").value === "" || !Number.isInteger(stock) || stock < 0 ? "Le stock doit être un nombre entier positif."
    : null;
  if (problem) {
    errorBox.textContent = problem;
    errorBox.hidden = false;
    return;
  }

  const saveBtn = $("#product-save");
  saveBtn.disabled = true;
  try {
    if (editingId) {
      await adminApi(`/api/admin/products/${editingId}`, { method: "PUT", body: data });
      toast("Produit modifié");
    } else {
      await adminApi("/api/admin/products", { method: "POST", body: data });
      toast("Produit ajouté");
    }
    closeModal();
    // Un nouveau matériau peut apparaître : on rafraîchit la liste de suggestions.
    state.meta = await api("/api/meta").catch(() => state.meta);
    fillCategorySelect();
    loadProducts();
  } catch (err) {
    if (err.status !== 401) {
      errorBox.textContent = err.message;
      errorBox.hidden = false;
    }
  } finally {
    saveBtn.disabled = false;
  }
});

// =====================================================
// Démarrage : session déjà ouverte ?
// =====================================================
api("/api/admin/me").then(showAdmin).catch(showLogin);

