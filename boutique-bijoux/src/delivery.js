// Livraison : modes, tarifs par wilaya et vérification de l'adresse.
// ↓↓↓ TARIFS À ADAPTER avec ceux de ton livreur (en DZD) ↓↓↓

import WILAYAS from "../public/data/wilayas.json";
import { json } from "./utils.js";

/** Tarif appliqué à toutes les wilayas qui n'ont pas de tarif particulier. */
const DEFAULT_FEES = { home: 700, office: 400 };

/** Tarifs particuliers, par numéro de wilaya. Exemple : "16": { home: 500, office: 300 } */
const FEES_BY_WILAYA = {};

export const DELIVERY_METHODS = ["home", "office"]; // à domicile, retrait au bureau

export function deliveryFee(code, method) {
  return (FEES_BY_WILAYA[code] || DEFAULT_FEES)[method];
}

/** Renvoie la wilaya si le code et la baladiya existent, sinon null. */
export function findWilaya(code, baladiya) {
  const w = WILAYAS.find((x) => x.code === code);
  return w && w.baladiyas.some(([name]) => name === baladiya) ? w : null;
}

/** GET /api/delivery → tarifs affichés dans le formulaire (recalculés à la commande). */
export function getDelivery() {
  return json({ defaults: DEFAULT_FEES, wilayas: FEES_BY_WILAYA });
}
