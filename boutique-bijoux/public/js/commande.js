// Page commande : wilaya / baladiya, frais de livraison, récapitulatif et envoi à POST /api/orders.
import { getCart, clearCart } from "./cart.js";
import { loadCartProducts } from "./cart-sync.js";
import { productPhoto } from "./cards.js";
import { createPicker } from "./picker.js";
import { api, html, render, formatPrice } from "./utils.js";

const $ = (sel) => document.querySelector(sel);
const form = $("#order-form");
const errorBox = $("#form-error");
const submitBtn = $("#submit");
const summary = $("#summary");
const MAIN_CITIES = ["16", "31", "25"]; // Alger, Oran, Constantine : proposées en haut de la liste

let lines = [];
let subtotal = 0;
let wilayas = [];
let fees = null;

// ---------- Livraison ----------
const baladiya = createPicker($("#baladiya-picker"), { id: "baladiya", label: "Baladiya", onChange: () => {} });
const wilaya = createPicker($("#wilaya-picker"), { id: "wilaya", label: "Wilaya", onChange: onWilaya });
baladiya.disabled = true;

async function loadDelivery() {
  const [list, f] = await Promise.all([api("/data/wilayas.json"), api("/api/delivery")]);
  wilayas = list;
  fees = f;
  const option = (w, extra) => ({ value: w.code, text: `${w.code} ${w.name}`, ar: w.ar, ...extra });
  wilaya.setOptions([
    ...MAIN_CITIES.map((c) => option(wilayas.find((w) => w.code === c), { group: "Main cities", shortcut: true })),
    ...wilayas.map((w) => option(w, { group: "All wilayas" })),
  ]);
}

function onWilaya(code) {
  const w = wilayas.find((x) => x.code === code);
  baladiya.setOptions(w ? w.baladiyas.map(([name, ar]) => ({ value: name, text: name, ar })) : []);
  baladiya.disabled = !w;
  updateFees();
}

const method = () => form.elements.delivery_method.value;
const currentFees = () => (fees && wilaya.value ? fees.wilayas[wilaya.value] || fees.defaults : null);

function updateFees() {
  const f = currentFees();
  document.querySelectorAll("[data-fee]").forEach((el) => { el.textContent = f ? formatPrice(f[el.dataset.fee]) : "—"; });
  const w = wilayas.find((x) => x.code === wilaya.value);
  $("#fee-note").textContent = w ? `Delivery fees for ${w.name}.` : "Choose your wilaya to see delivery fees.";
  const home = method() === "home";
  $("#address-field").hidden = !home; // inutile pour un retrait au bureau
  renderSummary();
}
form.addEventListener("change", (e) => { if (e.target.name === "delivery_method") updateFees(); });

// ---------- Récapitulatif ----------
async function refreshSummary() {
  const data = await loadCartProducts();
  lines = data.lines;
  subtotal = data.total;
  if (lines.length === 0) return location.replace("/panier");
  if (data.changes.length) showError(data.changes.join(" "));
  renderSummary();
}

function renderSummary() {
  if (!lines.length) return;
  const fee = currentFees()?.[method()];
  render(summary, html`
    <h2>Your order</h2>
    <ul class="summary-items">
      ${lines.map(({ product: p, qty }) => html`
        <li><span class="mini-photo">${productPhoto(p)}</span><span>${p.name}${qty > 1 ? ` × ${qty}` : ""}</span><span>${formatPrice(p.price * qty)}</span></li>`)}
    </ul>
    <div class="summary-row"><span>Subtotal</span><span>${formatPrice(subtotal)}</span></div>
    <div class="summary-row"><span>Shipping</span><span>${fee === undefined ? "—" : formatPrice(fee)}</span></div>
    <div class="summary-row summary-total"><span>Total</span><span>${formatPrice(subtotal + (fee || 0))}</span></div>
    <a class="btn-link" href="/panier">Edit cart</a>`);
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
}

/** Vérifications côté navigateur (le Worker revérifie tout de son côté). */
function validate(c) {
  if (!c.first_name) return ["Please enter your first name.", () => form.first_name.focus()];
  if (!c.last_name) return ["Please enter your last name.", () => form.last_name.focus()];
  if (!/^\+?\d{9,15}$/.test(c.phone.replace(/[\s.\-]/g, ""))) return ["Please enter a valid phone number.", () => form.phone.focus()];
  if (!c.wilaya) return ["Please choose your wilaya.", () => wilaya.showError()];
  if (!c.baladiya) return ["Please choose your baladiya.", () => baladiya.showError()];
  if (c.delivery_method === "home" && c.address.length < 5) return ["Please enter your full delivery address.", () => form.address.focus()];
  return null;
}

form.addEventListener("input", () => { errorBox.hidden = true; });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorBox.hidden = true;

  const fd = new FormData(form);
  const customer = Object.fromEntries(
    ["first_name", "last_name", "phone", "address", "delivery_method", "note"].map((k) => [k, String(fd.get(k) || "").trim()])
  );
  customer.wilaya = wilaya.value;
  customer.baladiya = baladiya.value;
  if (customer.delivery_method === "office") customer.address = "";

  const problem = validate(customer);
  if (problem) { problem[1](); return showError(problem[0]); }

  const items = getCart().map(({ id, qty }) => ({ id, qty }));
  if (items.length === 0) return location.replace("/panier");

  submitBtn.disabled = true;
  submitBtn.textContent = "Sending…";

  try {
    const res = await api("/api/orders", { method: "POST", body: { customer, items } });
    // Récapitulatif gardé pour la page de confirmation (même onglet uniquement)
    sessionStorage.setItem("derniere_commande", JSON.stringify({
      orderNumber: res.orderNumber,
      deliveryFee: res.deliveryFee,
      total: res.total,
      name: customer.first_name,
      items: lines.map(({ product: p, qty }) => ({ name: p.name, qty })),
    }));
    clearCart();
    location.href = `/confirmation?n=${encodeURIComponent(res.orderNumber)}`;
  } catch (err) {
    // Stock insuffisant : on recharge le panier corrigé et le récapitulatif
    if (err.status === 409) await refreshSummary().catch(() => {});
    showError(err.message || "Your order couldn't be sent. Please try again.");
    submitBtn.disabled = false;
    submitBtn.textContent = "Place order";
  }
});

refreshSummary().catch((err) => {
  console.error(err);
  render(summary, html`<p class="alert alert-error">We couldn't load your order summary. Please refresh the page.</p>`);
});
loadDelivery().catch((err) => {
  console.error(err);
  showError("We couldn't load the delivery options. Please refresh the page.");
});
