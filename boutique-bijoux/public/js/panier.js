// Page panier : liste, quantités, suppression, total.
import { setQty, removeFromCart } from "./cart.js";
import { loadCartProducts } from "./cart-sync.js";
import { html, render, formatPrice, imageUrl } from "./utils.js";

const container = document.querySelector("#cart");
const alertBox = document.querySelector("#cart-alert");
let lines = [];

async function init() {
  try {
    const data = await loadCartProducts();
    lines = data.lines;
    if (data.changes.length) {
      alertBox.textContent = data.changes.join(" ");
      alertBox.hidden = false;
    }
    renderCart();
  } catch (err) {
    console.error(err);
    render(container, html`<p class="alert alert-error">Impossible de charger le panier. Réessayez dans un instant.</p>`);
  }
}

function renderCart() {
  if (lines.length === 0) {
    render(container, html`<div class="empty-state" style="grid-column: 1 / -1">
      <h2>Votre panier est vide</h2>
      <p>Découvrez nos bijoux et ajoutez vos coups de cœur.</p>
      <a class="btn btn-primary" href="/">Voir la boutique</a>
    </div>`);
    return;
  }

  const total = lines.reduce((sum, l) => sum + l.product.price * l.qty, 0);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);

  render(container, html`
    <ul class="cart-list">
      ${lines.map(({ product: p, qty }) => html`
        <li class="cart-item" data-id="${p.id}">
          <a href="/produit?id=${p.id}"><img src="${imageUrl(p.image, "thumb")}" alt="${p.name}" loading="lazy"></a>
          <div>
            <a class="name" href="/produit?id=${p.id}">${p.name}</a>
            <div class="results-info">${formatPrice(p.price)} l'unité</div>
            <div class="line">
              <div class="qty" role="group" aria-label="Quantité de ${p.name}">
                <button type="button" data-action="dec" ${qty <= 1 ? html`disabled` : ""} aria-label="Diminuer">−</button>
                <input type="number" min="1" max="${p.stock}" value="${qty}" data-action="set" aria-label="Quantité">
                <button type="button" data-action="inc" ${qty >= p.stock ? html`disabled` : ""} aria-label="Augmenter">+</button>
              </div>
              <strong>${formatPrice(p.price * qty)}</strong>
              <button type="button" class="btn-link" data-action="remove">Retirer</button>
            </div>
            ${qty >= p.stock ? html`<p class="warning">Stock maximum atteint (${p.stock}).</p>` : ""}
          </div>
        </li>`)}
    </ul>

    <aside class="summary" aria-label="Récapitulatif">
      <h2>Récapitulatif</h2>
      <div class="summary-row"><span>Articles</span><span>${count}</span></div>
      <div class="summary-row summary-total"><span>Total</span><span>${formatPrice(total)}</span></div>
      <p class="note">Paiement en espèces à la livraison.</p>
      <a class="btn btn-primary btn-block" href="/commande">Passer commande</a>
      <a class="btn btn-ghost btn-block" href="/" style="margin-top: 10px">Continuer mes achats</a>
    </aside>`);
}

// Un seul écouteur pour toutes les lignes (délégation d'événements)
function lineFrom(target) {
  const li = target.closest(".cart-item");
  return li ? lines.find((l) => l.product.id === Number(li.dataset.id)) : null;
}

function changeQty(line, qty) {
  const clamped = Math.min(Math.max(1, Math.round(qty) || 1), line.product.stock);
  line.qty = clamped;
  setQty(line.product.id, clamped);
  renderCart();
}

container.addEventListener("click", (e) => {
  const action = e.target.closest("[data-action]")?.dataset.action;
  const line = lineFrom(e.target);
  if (!line || !action) return;
  if (action === "inc") changeQty(line, line.qty + 1);
  if (action === "dec") changeQty(line, line.qty - 1);
  if (action === "remove") {
    removeFromCart(line.product.id);
    lines = lines.filter((l) => l !== line);
    renderCart();
  }
});

container.addEventListener("change", (e) => {
  if (e.target.dataset.action !== "set") return;
  const line = lineFrom(e.target);
  if (line) changeQty(line, Number(e.target.value));
});

init();
