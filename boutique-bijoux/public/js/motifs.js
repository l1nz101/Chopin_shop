// Petits dessins par catégorie : affichés tant qu'un produit n'a pas de photo.
import { html } from "./utils.js";

const P = "#6D435A"; // prune
const T = "#B85D43"; // terracotta

const beads = Array.from({ length: 13 }, (_, k) => {
  const a = (Math.PI * k) / 12;
  return html`<circle cx="${(100 - 72 * Math.cos(a)).toFixed(1)}" cy="${(44 + 82 * Math.sin(a)).toFixed(1)}" r="6.5" fill="${P}"/>`;
});
const star8 = "100,130 104.6,138.9 114.1,135.9 111.1,145.4 120,150 111.1,154.6 114.1,164.1 104.6,161.1 100,170 95.4,161.1 85.9,164.1 88.9,154.6 80,150 88.9,145.4 85.9,135.9 95.4,138.9";
const star6 = "100,19 108.5,30.4 122.5,32 116.9,45 122.5,58 108.5,59.6 100,71 91.6,59.6 77.5,58 83.1,45 77.5,32 91.5,30.4";

const necklace = html`${beads}<polygon points="${star8}" fill="${T}"/>`;
const keychain = html`
  <circle cx="100" cy="52" r="26" fill="none" stroke="${P}" stroke-width="8"/>
  <path d="M100 78v26" stroke="${P}" stroke-width="7" stroke-linecap="round"/>
  <path d="M100 172c-46-30-40-66-18-66 10 0 16 7 18 13 2-6 8-13 18-13 22 0 28 36-18 66z" fill="${T}"/>`;

const MOTIFS = {
  "boucles-oreilles": html`
    <g fill="none" stroke="${P}" stroke-width="7"><circle cx="60" cy="86" r="28"/><circle cx="140" cy="86" r="28"/></g>
    <g fill="${T}"><circle cx="60" cy="130" r="12"/><circle cx="140" cy="130" r="12"/></g>`,
  "colliers": necklace,
  "collier-simple": html`
    <path d="M28 44c4 62 38 88 72 88s68-26 72-88" fill="none" stroke="${P}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="100" cy="148" r="15" fill="${T}"/>`,
  "bagues": html`<circle cx="100" cy="115" r="50" fill="none" stroke="${P}" stroke-width="12"/><polygon points="${star6}" fill="${T}"/>`,
  "bracelets": html`<g fill="none" stroke-width="14"><circle cx="76" cy="100" r="40" stroke="${P}"/><circle cx="128" cy="100" r="40" stroke="${T}"/></g>`,
  "keychain": keychain,
  "felt-keychains": html`
    <circle cx="100" cy="46" r="24" fill="none" stroke="${P}" stroke-width="8"/>
    <path d="M100 70v22" stroke="${P}" stroke-width="7" stroke-linecap="round"/>
    <g fill="${T}"><circle cx="100" cy="110" r="17"/><circle cx="126" cy="129" r="17"/><circle cx="116" cy="160" r="17"/><circle cx="84" cy="160" r="17"/><circle cx="74" cy="129" r="17"/></g>
    <circle cx="100" cy="138" r="14" fill="#F1E9D2"/>`,
};

export function motif(slug) {
  return html`<svg class="motif" viewBox="0 0 200 200" aria-hidden="true">${MOTIFS[slug] || keychain}</svg>`;
}
