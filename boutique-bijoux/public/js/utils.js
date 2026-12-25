// Fonctions partagées par toutes les pages.
import { CONFIG } from "./config.js";

// ---------- HTML sûr ----------
// html`<p>${valeur}</p>` échappe automatiquement chaque valeur insérée.
// Seul du HTML produit par html`` lui-même est inséré tel quel (listes imbriquées, etc.).
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderValue(v) {
  if (v instanceof SafeHtml) return v.value;
  if (Array.isArray(v)) return v.map(renderValue).join("");
  if (v === null || v === undefined || v === false) return "";
  return escapeHtml(v);
}

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => { out += renderValue(v) + strings[i + 1]; });
  return new SafeHtml(out);
}

/** Remplace le contenu d'un élément par du HTML construit avec html``. */
export function render(el, content) {
  el.innerHTML = renderValue(content);
}

// ---------- Prix ----------
const factor = 10 ** CONFIG.PRICE_DECIMALS;
const priceFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: CONFIG.PRICE_DECIMALS,
  maximumFractionDigits: CONFIG.PRICE_DECIMALS,
});

/** 3500 → "3,500 DZD" (la valeur reçue est en plus petite unité). */
export function formatPrice(amount) {
  return `${priceFormat.format((amount || 0) / factor)} ${CONFIG.CURRENCY}`;
}
/** Valeur saisie (ex. "35,50") → entier en plus petite unité, ou null. */
export function toMinorUnits(input) {
  const n = Number(String(input).replace(",", ".").replace(/\s/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * factor);
}
/** Entier en plus petite unité → valeur pour un champ de saisie. */
export function fromMinorUnits(amount) {
  return (amount / factor).toFixed(CONFIG.PRICE_DECIMALS);
}

// ---------- Images Cloudinary ----------
// Deux tailles seulement pour économiser les crédits : 400x400 et 1200x1200.
const SIZES = {
  thumb: "f_auto,q_auto,c_fill,w_400,h_400",
  large: "f_auto,q_auto,c_fill,w_1200,h_1200",
};

const PLACEHOLDER =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#E3EDCF"/><circle cx="200" cy="185" r="62" fill="none" stroke="#C2D896" stroke-width="10"/><circle cx="200" cy="112" r="16" fill="#C2D896"/><text x="200" y="305" text-anchor="middle" font-family="Georgia,serif" font-size="22" fill="#6D435A">Photo coming soon</text></svg>`
  );

export function imageUrl(publicId, size = "thumb") {
  if (!publicId || CONFIG.CLOUDINARY_CLOUD_NAME === "TON_CLOUD_NAME") return PLACEHOLDER;
  const path = publicId.split("/").map(encodeURIComponent).join("/");
  return `https://res.cloudinary.com/${CONFIG.CLOUDINARY_CLOUD_NAME}/image/upload/${SIZES[size]}/${path}`;
}

// ---------- Stock ----------
export function stockBadge(stock) {
  if (stock <= 0) return html`<span class="badge badge-out">Sold out</span>`;
  if (stock < CONFIG.LOW_STOCK) return html`<span class="badge badge-low">Last pieces</span>`;
  return ""; // en stock : pas de badge, pour laisser la place à la photo
}

// ---------- Appels à l'API ----------
/** fetch JSON ; lève une Error (avec .status et .data) si la réponse n'est pas OK. */
export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  let data = null;
  try { data = await res.json(); } catch { /* réponse vide */ }
  if (!res.ok) {
    const err = new Error(data?.error || `Error ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// ---------- Notification discrète ----------
let toastTimer;
export function toast(message) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

/** Retarde l'appel d'une fonction (utile pour la recherche pendant la frappe). */
export function debounce(fn, delay = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

/** Année courante dans le pied de page. */
document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });
