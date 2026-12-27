// Accueil : choix de la catégorie, puis une section de 4 produits par catégorie.
import { api, html, render, imageUrl } from "./utils.js";
import { productCard } from "./cards.js";
import { motif } from "./motifs.js";

// Anciens liens du catalogue (/?category=…) → nouvelle page boutique
if (/[?&](category|q|min|max|sort|page|material)=/.test(location.search)) location.replace(`/shop${location.search}`);

const cards = document.querySelector("#category-cards");
const sections = document.querySelector("#category-sections");

try {
  const data = await api("/api/home");
  if (data.sections.length === 0) {
    render(cards, html`<p class="empty-state">New pieces are coming soon.</p>`);
  } else {
    render(cards, data.sections.map((s) => html`
      <a class="category-card" href="#${s.slug}"><span class="tile">${motif(s.slug)}</span><span class="name">${s.label}</span></a>`));

    render(sections, data.sections.map((s) => html`
      <section id="${s.slug}" class="category-section" aria-labelledby="title-${s.slug}">
        <div class="container">
          <h2 id="title-${s.slug}" class="with-sparkle">${s.label}</h2>
          <div class="product-row">${s.items.map(productCard)}</div>
          <a class="btn btn-dark" href="/shop?category=${s.slug}">View all ${s.label.toLowerCase()}</a>
        </div>
      </section>`));
    fillHero(data.sections);
    // Lien direct vers une catégorie (/#bagues) : la section n'existait pas encore au chargement
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }
} catch (err) {
  console.error(err);
  render(cards, html`<p class="alert alert-error">We couldn't load the shop. Please try again in a moment.</p>`);
}

/** Les 4 cadres du haut prennent une photo par catégorie ; sans photo, le dessin de la catégorie. */
function fillHero(list) {
  const picks = [];
  for (let i = 0; i < 4; i++) for (const s of list) if (s.items[i]) picks.push(s.items[i]);
  picks.sort((a, b) => Boolean(b.image) - Boolean(a.image));
  document.querySelectorAll(".hero-photo").forEach((el, i) => {
    const p = picks[i];
    if (!p) return;
    render(el, p.image ? html`<img src="${imageUrl(p.image, "large")}" alt="">` : motif(p.category));
  });
}
