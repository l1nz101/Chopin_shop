// Constantes partagées par tout le back-end.

// Catégories autorisées (slug enregistré en base → libellé affiché).
// Pour en ajouter une : ajoute une ligne ici, le front la récupère via /api/meta.
export const CATEGORIES = [
  { slug: "bagues", label: "Rings" },
  { slug: "colliers", label: "Necklaces" },
  { slug: "bracelets", label: "Bracelets" },
  { slug: "boucles-oreilles", label: "Earrings" },
  { slug: "felt-keychains", label: "Felt keychains" },
  { slug: "collier-simple", label: "Simple necklaces" },
  { slug: "keychain", label: "Keychains" },
];

// Statuts possibles d'une commande.
export const STATUSES = [
  { slug: "en_attente", label: "En attente" },
  { slug: "confirmee", label: "Confirmée" },
  { slug: "expediee", label: "Expédiée" },
  { slug: "livree", label: "Livrée" },
  { slug: "annulee", label: "Annulée" },
];

export const HOME_ITEMS = 4;          // produits par catégorie sur l'accueil
export const PAGE_SIZE = 24;          // produits par page du catalogue
export const MAX_IMAGES = 8;          // photos max par produit
export const MAX_ITEMS_PER_ORDER = 30;
export const MAX_QTY_PER_ITEM = 20;
export const SESSION_DAYS = 7;        // durée de la session admin
