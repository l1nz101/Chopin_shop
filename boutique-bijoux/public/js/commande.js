// Page commande : récapitulatif + formulaire client + envoi à POST /api/orders.
import { getCart, clearCart } from "./cart.js";
import { loadCartProducts } from "./cart-sync.js";
import { api, html, render, formatPrice } from "./utils.js";

const form = document.querySelector("#order-form");
const errorBox = document.querySelector("#form-error");
const submitBtn = document.querySelector("#submit");
const summary = document.querySelector("#summary");

let lines = [];

async function refreshSummary() {
  const data = await loadCartProducts();
  lines = data.lines;
  if (lines.length === 0) {
    location.replace("/panier");
    return;
  }
  if (data.changes.length) showError(data.changes.join(" "));

  render(summary, html`
    <h2>Ma commande</h2>
    <ul class="mini-items">
      ${lines.map(({ product: p, qty }) => html`
        <li><span>${p.name} × ${qty}</span><span>${formatPrice(p.price * qty)}</span></li>`)}
    </ul>
    <div class="summary-row summary-total"><span>Total</span><span>${formatPrice(data.total)}</span></div>
    <a class="btn-link" href="/panier">Modifier le panier</a>`);
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
}

/** Vérifications côté navigateur (le Worker revérifie tout de son côté). */
function validate(c) {
  if (!c.last_name || !c.first_name) return "Indiquez votre nom et votre prénom.";
  if (!/^\+?\d{9,15}$/.test(c.phone.replace(/[\s.\-]/g, ""))) return "Numéro de téléphone invalide.";
  if (!c.wilaya) return "Indiquez votre wilaya ou votre ville.";
  if (c.address.length < 5) return "Indiquez une adresse de livraison complète.";
  if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return "Adresse e-mail invalide.";
  return null;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorBox.hidden = true;

  const fd = new FormData(form);
  const customer = Object.fromEntries(
    ["first_name", "last_name", "phone", "address", "wilaya", "email", "note"].map((k) => [k, String(fd.get(k) || "").trim()])
  );
  const problem = validate(customer);
  if (problem) return showError(problem);

  const items = getCart().map(({ id, qty }) => ({ id, qty }));
  if (items.length === 0) return location.replace("/panier");

  submitBtn.disabled = true;
  submitBtn.textContent = "Envoi en cours…";

  try {
    const res = await api("/api/orders", { method: "POST", body: { customer, items } });

    // Récapitulatif gardé pour la page de confirmation (même onglet uniquement)
    sessionStorage.setItem("derniere_commande", JSON.stringify({
      orderNumber: res.orderNumber,
      total: res.total,
      name: customer.first_name,
      items: lines.map(({ product: p, qty }) => ({ name: p.name, qty })),
    }));
    clearCart();
    location.href = `/confirmation?n=${encodeURIComponent(res.orderNumber)}`;
  } catch (err) {
    showError(err.message || "La commande n'a pas pu être enregistrée.");
    // Stock insuffisant : on recharge le panier corrigé et le récapitulatif
    if (err.status === 409) await refreshSummary().catch(() => {});
    submitBtn.disabled = false;
    submitBtn.textContent = "Confirmer la commande";
  }
});

refreshSummary().catch((err) => {
  console.error(err);
  render(summary, html`<p class="alert alert-error">Impossible de charger le récapitulatif.</p>`);
});
