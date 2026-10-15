// Panier stocké dans le localStorage.
// On ne garde que { id, qty } : les prix et le stock sont toujours rechargés depuis l'API.

const KEY = "panier_v1";

export function getCart() {
  try {
    const items = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(items)
      ? items.filter((i) => Number.isInteger(i?.id) && Number.isInteger(i?.qty) && i.qty > 0)
      : [];
  } catch {
    return [];
  }
}

function saveCart(items) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch { /* stockage indisponible (navigation privée stricte) */ }
  updateCartCount();
}

/** Ajoute qty exemplaires d'un produit, sans dépasser max (le stock). Renvoie la quantité finale. */
export function addToCart(id, qty, max) {
  const items = getCart();
  const line = items.find((i) => i.id === id);
  const current = line ? line.qty : 0;
  const next = Math.min(current + qty, max);
  if (line) line.qty = next;
  else if (next > 0) items.push({ id, qty: next });
  saveCart(items);
  return next;
}

/** Fixe la quantité d'une ligne (0 = suppression). */
export function setQty(id, qty) {
  let items = getCart();
  if (qty <= 0) items = items.filter((i) => i.id !== id);
  else items = items.map((i) => (i.id === id ? { ...i, qty } : i));
  saveCart(items);
}

export function removeFromCart(id) {
  setQty(id, 0);
}

export function clearCart() {
  saveCart([]);
}

export function qtyInCart(id) {
  return getCart().find((i) => i.id === id)?.qty || 0;
}

/** Met à jour la pastille du nombre d'articles dans l'en-tête. */
export function updateCartCount() {
  const count = getCart().reduce((sum, i) => sum + i.qty, 0);
  document.querySelectorAll(".cart-count").forEach((el) => {
    el.textContent = count;
    el.hidden = count === 0;
  });
}

// Synchronise la pastille entre plusieurs onglets ouverts.
window.addEventListener("storage", (e) => { if (e.key === KEY) updateCartCount(); });
updateCartCount();
