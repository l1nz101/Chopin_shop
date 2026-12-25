// Carte produit partagée par l'accueil, la boutique et la page produit.
import { addToCart, qtyInCart } from "./cart.js";
import { html, formatPrice, imageUrl, stockBadge, toast } from "./utils.js";
import { motif } from "./motifs.js";

/** Photo du produit, ou dessin de sa catégorie s'il n'en a pas encore. */
export function productPhoto(p, size = "thumb") {
  return p.image
    ? html`<img src="${imageUrl(p.image, size)}" alt="${p.name}" loading="lazy" width="400" height="400">`
    : motif(p.category);
}

export function productCard(p) {
  return html`
    <article class="product-card ${p.stock <= 0 ? "is-out" : ""}">
      <a class="card-link" href="/produit?id=${p.id}">
        <span class="thumb">${productPhoto(p)}${stockBadge(p.stock)}</span>
        <span class="name">${p.name}</span>
        <span class="price">${formatPrice(p.price)}</span>
      </a>
      <button class="btn btn-ghost btn-block" type="button" data-add="${p.id}" data-stock="${p.stock}" data-name="${p.name}"
        aria-label="Add ${p.name} to cart" ${p.stock <= 0 ? html`disabled` : ""}>${p.stock <= 0 ? "Sold out" : "Add to cart"}</button>
    </article>`;
}

// Un seul écouteur pour tous les boutons « Add to cart » des cartes
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-add]");
  if (!btn) return;
  const id = Number(btn.dataset.add);
  const stock = Number(btn.dataset.stock);
  if (qtyInCart(id) >= stock) return toast("You already have all the available stock in your cart");
  addToCart(id, 1, stock);
  toast(`${btn.dataset.name} added to your cart`);
});
