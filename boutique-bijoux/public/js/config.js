// =========================================================
// Configuration du front — à adapter à ta boutique.
// =========================================================
export const CONFIG = {
  // Nom affiché (pense aussi à le changer dans le <header> de chaque page HTML)
  SHOP_NAME: "Chopin Shop",

  // Devise : les prix sont stockés en entiers dans la plus petite unité.
  // Dinar algérien : PRICE_DECIMALS = 0 (1 = 1 DA). Euro : CURRENCY "€", PRICE_DECIMALS = 2.
  CURRENCY: "DZD",
  PRICE_DECIMALS: 0,

  // Cloudinary : ton "Cloud name" (page d'accueil de la console) et le preset non signé.
  CLOUDINARY_CLOUD_NAME: "brgha5q5",
  CLOUDINARY_UPLOAD_PRESET: "chopin_shop_product",

  // En dessous de ce stock, le badge "Dernières pièces" s'affiche.
  LOW_STOCK: 3,
};
