// Page panier : liste, quantités, suppression, total.
import { setQty, removeFromCart } from "./cart.js";
import { loadCartProducts } from "./cart-sync.js";
import { productPhoto } from "./cards.js";
import { html, render, formatPrice } from "./utils.js";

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
    render(container, html`<p class="alert alert-error">We couldn't load your cart. Please try again in a moment.</p>`);
  }
}

function renderCart() {
  if (lines.length === 0) {
    render(container, html`<div class="empty-state" style="grid-column: 1 / -1">
      <h2>Your cart is empty</h2>
      <p>Have a look around and pick your treasures.</p>
      <a class="btn btn-primary" href="/shop">Shop all</a>
    </div>`);
    return;
  }

  const total = lines.reduce((sum, l) => sum + l.product.price * l.qty, 0);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);

  render(container, html`
    <ul class="cart-list">
      ${lines.map(({ product: p, qty }) => html`
        <li class="cart-item" data-id="${p.id}">
          <a class="mini-photo" href="/produit?id=${p.id}">${productPhoto(p)}</a>
          <div>
            <a class="name" href="/produit?id=${p.id}">${p.name}</a>
            <div class="results-info">${formatPrice(p.price)} each</div>
            <div class="line">
              <div class="qty" role="group" aria-label="Quantity of ${p.name}">
                <button type="button" data-action="dec" ${qty <= 1 ? html`disabled` : ""} aria-label="Decrease">−</button>
                <input type="number" min="1" max="${p.stock}" value="${qty}" data-action="set" aria-label="Quantity">
                <button type="button" data-action="inc" ${qty >= p.stock ? html`disabled` : ""} aria-label="Increase">+</button>
              </div>
              <strong>${formatPrice(p.price * qty)}</strong>
              <button type="button" class="btn-link" data-action="remove">Remove</button>
            </div>
            ${qty >= p.stock ? html`<p class="warning">That's all we have in stock (${p.stock}).</p>` : ""}
          </div>
        </li>`)}
    </ul>

    <aside class="summary" aria-label="Order summary">
      <h2>Order summary</h2>
      <div class="summary-row"><span>Items</span><span>${count}</span></div>
      <div class="summary-row"><span>Shipping</span><span>At checkout</span></div>
      <div class="summary-row summary-total"><span>Subtotal</span><span>${formatPrice(total)}</span></div>
      <p class="note">Cash on delivery.</p>
      <a class="btn btn-primary btn-block" href="/commande">Checkout</a>
      <a class="btn-link" href="/shop">Continue shopping</a>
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
