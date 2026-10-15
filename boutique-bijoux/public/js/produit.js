// Page produit : galerie, informations, quantité limitée au stock, ajout au panier.
import { addToCart, qtyInCart } from "./cart.js";
import { CONFIG } from "./config.js";
import { api, html, render, formatPrice, imageUrl, stockBadge, toast } from "./utils.js";

const container = document.querySelector("#product");
const id = Number(new URLSearchParams(location.search).get("id"));

let product = null;
let current = 0; // index de la photo affichée

async function init() {
  if (!Number.isInteger(id) || id < 1) return showNotFound();
  try {
    const [p, meta] = await Promise.all([api(`/api/products/${id}`), api("/api/meta").catch(() => null)]);
    product = p;
    product.categoryLabel = meta?.categories.find((c) => c.slug === p.category)?.label || p.category;
    renderProduct();
  } catch (err) {
    if (err.status === 404) return showNotFound();
    render(container, html`<p class="alert alert-error">Impossible de charger ce produit. Réessayez dans un instant.</p>`);
  }
}

function showNotFound() {
  document.querySelector("#crumb-name").textContent = "Introuvable";
  render(container, html`<div class="empty-state" style="grid-column: 1 / -1">
    <h2>Ce bijou n'est plus disponible</h2>
    <p>Il a peut-être été retiré de la boutique.</p>
    <a class="btn btn-primary" href="/">Voir les autres bijoux</a>
  </div>`);
}

/** Quantité encore ajoutable : stock moins ce qui est déjà dans le panier. */
function remaining() {
  return Math.max(0, product.stock - qtyInCart(product.id));
}

function renderProduct() {
  const p = product;
  document.title = `${p.name} — ${CONFIG.SHOP_NAME}`;
  document.querySelector("#crumb-name").textContent = p.name;
  const images = p.images.length ? p.images : [null];
  const left = remaining();

  render(container, html`
    <section aria-label="Photos">
      <button class="gallery-main" type="button" id="main-photo" aria-label="Agrandir la photo">
        <img src="${imageUrl(images[0], "large")}" alt="${p.name}" width="1200" height="1200">
      </button>
      ${images.length > 1 ? html`
        <div class="gallery-thumbs" role="list">
          ${images.map((img, i) => html`
            <button type="button" role="listitem" data-index="${i}" aria-current="${String(i === 0)}" aria-label="Photo ${i + 1}">
              <img src="${imageUrl(img, "thumb")}" alt="" loading="lazy">
            </button>`)}
        </div>` : ""}
    </section>

    <section class="product-info">
      <h1>${p.name}</h1>
      <p class="price">${formatPrice(p.price)}</p>
      ${stockBadge(p.stock)}
      <p class="description">${p.description || ""}</p>
      <ul class="specs">
        <li><span>Catégorie</span><span>${p.categoryLabel}</span></li>
        ${p.material ? html`<li><span>Matériau</span><span>${p.material}</span></li>` : ""}
        <li><span>En stock</span><span>${p.stock > 0 ? `${p.stock} pièce${p.stock > 1 ? "s" : ""}` : "Rupture"}</span></li>
      </ul>

      ${p.stock > 0 ? html`
        <div class="buy-row">
          <div class="qty" role="group" aria-label="Quantité">
            <button type="button" data-qty="-1" aria-label="Diminuer">−</button>
            <input id="qty" type="number" min="1" max="${Math.max(1, left)}" value="1" aria-label="Quantité">
            <button type="button" data-qty="1" aria-label="Augmenter">+</button>
          </div>
          <button id="add" class="btn btn-primary" type="button">Ajouter au panier</button>
        </div>
        <p id="cart-hint" class="results-info" style="margin-top: 10px"></p>`
      : html`<button class="btn btn-primary btn-block" type="button" disabled>Rupture de stock</button>`}
    </section>`);

  bindEvents();
  updateBuyState();
}

function bindEvents() {
  const qtyInput = container.querySelector("#qty");

  // Miniatures
  container.querySelector(".gallery-thumbs")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-index]");
    if (btn) showPhoto(Number(btn.dataset.index));
  });

  // Agrandissement
  container.querySelector("#main-photo").addEventListener("click", openLightbox);

  if (!qtyInput) return;

  // Boutons − / +
  container.querySelectorAll("[data-qty]").forEach((btn) =>
    btn.addEventListener("click", () => {
      qtyInput.value = clampQty(Number(qtyInput.value) + Number(btn.dataset.qty));
      updateBuyState();
    })
  );
  qtyInput.addEventListener("change", () => {
    qtyInput.value = clampQty(Number(qtyInput.value));
    updateBuyState();
  });

  // Ajout au panier
  container.querySelector("#add").addEventListener("click", () => {
    const qty = clampQty(Number(qtyInput.value));
    if (remaining() <= 0) return;
    addToCart(product.id, qty, product.stock);
    toast(`${product.name} ajouté au panier`);
    qtyInput.value = 1;
    updateBuyState();
  });
}

function clampQty(n) {
  const max = Math.max(1, remaining());
  return Math.min(Math.max(1, Number.isFinite(n) ? Math.round(n) : 1), max);
}

/** Active / désactive les boutons selon le stock restant. */
function updateBuyState() {
  const qtyInput = container.querySelector("#qty");
  if (!qtyInput) return;
  const left = remaining();
  const value = Number(qtyInput.value);
  qtyInput.max = Math.max(1, left);
  container.querySelector('[data-qty="-1"]').disabled = value <= 1;
  container.querySelector('[data-qty="1"]').disabled = value >= left;
  container.querySelector("#add").disabled = left <= 0;

  const inCart = qtyInCart(product.id);
  container.querySelector("#cart-hint").textContent =
    left <= 0 ? "Tout le stock disponible est déjà dans votre panier."
    : inCart ? `Déjà ${inCart} dans votre panier.` : "";
}

// ---------- Galerie ----------
function showPhoto(index) {
  const images = product.images;
  if (!images.length) return;
  current = (index + images.length) % images.length;
  container.querySelector("#main-photo img").src = imageUrl(images[current], "large");
  container.querySelectorAll(".gallery-thumbs button").forEach((b, i) => b.setAttribute("aria-current", String(i === current)));
}

const lightbox = document.querySelector("#lightbox");
const lbImg = document.querySelector("#lightbox-img");

function openLightbox() {
  lbImg.src = imageUrl(product.images[current] || null, "large");
  lbImg.alt = product.name;
  const several = product.images.length > 1;
  lightbox.querySelectorAll(".lb-prev, .lb-next").forEach((b) => { b.hidden = !several; });
  lightbox.showModal();
}

function stepLightbox(delta) {
  showPhoto(current + delta);
  lbImg.src = imageUrl(product.images[current], "large");
}

lightbox.addEventListener("click", (e) => {
  const action = e.target.closest("[data-lb]")?.dataset.lb;
  if (action === "close" || e.target === lightbox || e.target.classList.contains("lightbox-inner")) lightbox.close();
  if (action === "prev") stepLightbox(-1);
  if (action === "next") stepLightbox(1);
});
lightbox.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") stepLightbox(-1);
  if (e.key === "ArrowRight") stepLightbox(1);
});

init();
