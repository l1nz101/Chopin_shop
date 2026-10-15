// Recharge les produits du panier depuis l'API et corrige le panier si besoin :
// produit retiré ou en rupture → ligne supprimée ; quantité > stock → ramenée au stock.
// Utilisé par le panier et la page de commande.
import { getCart, setQty } from "./cart.js";
import { api } from "./utils.js";

/**
 * @returns {Promise<{ lines: Array<{product, qty}>, total: number, changes: string[] }>}
 */
export async function loadCartProducts() {
  const cart = getCart();
  if (cart.length === 0) return { lines: [], total: 0, changes: [] };

  const { items } = await api(`/api/cart?ids=${cart.map((i) => i.id).join(",")}`);
  const byId = new Map(items.map((p) => [p.id, p]));
  const lines = [];
  const changes = [];

  for (const { id, qty } of cart) {
    const product = byId.get(id);
    if (!product || product.stock <= 0) {
      setQty(id, 0);
      changes.push(product ? `« ${product.name} » est en rupture et a été retiré.` : "Un article n'est plus disponible et a été retiré.");
      continue;
    }
    let finalQty = qty;
    if (qty > product.stock) {
      finalQty = product.stock;
      setQty(id, finalQty);
      changes.push(`Quantité de « ${product.name} » ramenée à ${finalQty} (stock disponible).`);
    }
    lines.push({ product, qty: finalQty });
  }

  const total = lines.reduce((sum, l) => sum + l.product.price * l.qty, 0);
  return { lines, total, changes };
}
