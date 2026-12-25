// Page produit : galerie, informations, quantité limitée au stock, ajout au panier.
import { addToCart, qtyInCart } from "./cart.js";
import { CONFIG } from "./config.js";
import { productCard } from "./cards.js";
import { motif } from "./motifs.js";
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
    loadRelated().catch(console.error);
  } catch (err) {
    if (err.status === 404) return showNotFound();
    render(container, html`<p class="alert alert-error">We couldn't load this piece. Please try again in a moment.</p>`);
  }
}

/** Jusqu'à 4 autres produits de la même catégorie. */
async function loadRelated() {
  const { items } = await api(`/api/products?category=${encodeURIComponent(product.category)}`);
  const others = items.filter((p) => p.id !== product.id && p.stock > 0).slice(0, 4);
  if (!others.length) return;
  render(document.querySelector("#related-grid"), others.map(productCard));
  document.querySelector("#related").hidden = false;
}

function showNotFound() {
  render(container, html`<div class="empty-state" style="grid-column: 1 / -1">
    <h2>This piece is no longer available</h2>
    <p>It may have been removed from the shop.</p>
    <a class="btn btn-primary" href="/shop">See other pieces</a>
  </div>`);
}

/** Quantité encore ajoutable : stock moins ce qui est déjà dans le panier. */
function remaining() {
  return Math.max(0, product.stock - qtyInCart(product.id));
}

function renderProduct() {
  const p = product;
  document.title = `${p.name} — ${CONFIG.SHOP_NAME}`;
  const left = remaining();

  render(container, html`
    <section class="gallery" aria-label="Photos">
      ${p.images.length ? html`
        <button class="gallery-main" type="button" id="main-photo" aria-label="Enlarge photo">
          <img src="${imageUrl(p.images[0], "large")}" alt="${p.name}" width="1200" height="1200">
        </button>` : html`<div class="gallery-main">${motif(p.category)}</div>`}
      ${p.images.length > 1 ? html`
        <div class="gallery-thumbs">
          ${p.images.map((img, i) => html`
            <button type="button" data-index="${i}" aria-current="${String(i === 0)}" aria-label="Photo ${i + 1}">
              <img src="${imageUrl(img, "thumb")}" alt="" loading="lazy">
            </button>`)}
        </div>` : ""}
    </section>

    <section class="product-info">
      <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/shop?category=${p.category}">${p.categoryLabel}</a> / <span>${p.name}</span></nav>
      <h1 class="with-sparkle">${p.name}</h1>
      <p class="price">${formatPrice(p.price)}</p>
      ${stockBadge(p.stock)}
      ${p.description ? html`<p class="description">${p.description}</p>` : ""}
      ${p.material ? html`<p class="material"><span>Material</span> ${p.material}</p>` : ""}

      ${p.stock > 0 ? html`
        <div class="buy-row">
          <div class="qty" role="group" aria-label="Quantity">
            <button type="button" data-qty="-1" aria-label="Decrease">−</button>
            <input id="qty" type="number" min="1" max="${Math.max(1, left)}" value="1" aria-label="Quantity">
            <button type="button" data-qty="1" aria-label="Increase">+</button>
          </div>
          <button id="add" class="btn btn-primary btn-lg" type="button">Add to cart</button>
        </div>
        <p id="cart-hint" class="results-info"></p>`
      : html`<button class="btn btn-primary btn-lg btn-block" type="button" disabled>Sold out</button>`}

      <details class="accordion">
        <summary>Size guide</summary>
        <p><strong>Rings:</strong> wrap a strip of paper around your finger, mark where it meets and measure the length in millimetres. That number is your European ring size.</p>
        <p><strong>Necklaces and bracelets:</strong> measure one you already like, laid flat from end to end.</p>
        <p>Not sure? Write to us before ordering.</p>
      </details>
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
  container.querySelector("#main-photo")?.addEventListener("click", openLightbox);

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
    toast(`${product.name} added to your cart`);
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
    left <= 0 ? "You already have all the available stock in your cart."
    : inCart ? `${inCart} already in your cart.` : "";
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
