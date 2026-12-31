// Menu du haut et liens du pied de page : toujours les catégories de src/config.js.
// La dernière liste connue est gardée dans le navigateur pour s'afficher sans attendre.
import { api, html, render } from "./utils.js";

const KEY = "categories_v1";
const menu = document.querySelector("#main-nav");
const footer = document.querySelector("#footer-categories");
const onShop = /^\/shop(\.html)?\/?$/.test(location.pathname);
let current = new URLSearchParams(location.search).get("category") || "";

/** Souligne la catégorie affichée (appelé aussi par la page boutique quand on change de filtre). */
export function highlightNav(category = current) {
  current = category;
  if (!onShop) return;
  const target = category ? `/shop?category=${encodeURIComponent(category)}` : "/shop";
  menu.querySelectorAll("a").forEach((a) => {
    if (a.getAttribute("href") === target) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

function draw(categories) {
  const links = categories.map((c) => html`<a href="/shop?category=${c.slug}">${c.label}</a>`);
  render(menu, [html`<a href="/shop">Shop all</a>`, links]);
  render(footer, [html`<a href="/shop">All jewelry</a>`, links]);
  highlightNav();
}

let known = null;
try { known = localStorage.getItem(KEY); if (known) draw(JSON.parse(known)); } catch { /* stockage indisponible */ }
highlightNav();

api("/api/meta").then(({ categories }) => {
  const fresh = JSON.stringify(categories);
  if (fresh === known) return;
  draw(categories);
  try { localStorage.setItem(KEY, fresh); } catch { /* stockage indisponible */ }
}).catch(console.error); // en cas d'échec, le menu écrit dans la page reste affiché
