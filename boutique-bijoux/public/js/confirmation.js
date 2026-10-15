// Page de confirmation : affiche le numéro de commande et un petit récapitulatif.
import "./cart.js";
import { html, render, formatPrice } from "./utils.js";

const number = new URLSearchParams(location.search).get("n") || "";
document.querySelector("#order-number").textContent = /^CMD-\d+$/.test(number) ? number : "—";

// Récapitulatif enregistré par la page commande (même onglet uniquement)
let last = null;
try { last = JSON.parse(sessionStorage.getItem("derniere_commande") || "null"); } catch { /* ignore */ }

if (last && last.orderNumber === number) {
  if (last.name) document.querySelector("#confirm-title").textContent = `Merci ${last.name} !`;
  render(document.querySelector("#order-recap"), html`
    <ul class="mini-items" style="text-align: left; max-width: 360px; margin: 0 auto 16px">
      ${last.items.map((it) => html`<li><span>${it.name}</span><span>× ${it.qty}</span></li>`)}
      <li class="summary-total"><span>Total à régler</span><span>${formatPrice(last.total)}</span></li>
    </ul>`);
}
