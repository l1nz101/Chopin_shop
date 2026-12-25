// Routes des commandes : création publique + gestion admin.

import { json, error, readJson, cleanString, toInt, placeholders } from "./utils.js";
import { DELIVERY_METHODS, deliveryFee, findWilaya } from "./delivery.js";
import { STATUSES, MAX_ITEMS_PER_ORDER, MAX_QTY_PER_ITEM } from "./config.js";

const STATUS_SLUGS = STATUSES.map((s) => s.slug);
const ADMIN_PAGE_SIZE = 50;

// ===================== PUBLIC =====================

/** Valide les coordonnées du client. Renvoie { data } ou { err }. */
function validateCustomer(c) {
  const data = {
    first_name: cleanString(c?.first_name, 60),
    last_name: cleanString(c?.last_name, 60),
    phone: cleanString(c?.phone, 30),
    address: cleanString(c?.address, 200),
    wilaya: cleanString(c?.wilaya, 2),          // numéro, ex. "16"
    baladiya: cleanString(c?.baladiya, 80),
    delivery_method: c?.delivery_method,
    email: cleanString(c?.email, 120),
    note: cleanString(c?.note, 500),
  };
  if (!data.first_name) return { err: "Please enter your first name." };
  if (!data.last_name) return { err: "Please enter your last name." };
  // Téléphone : chiffres, espaces, points, tirets, + au début ; 9 à 15 chiffres.
  const digits = data.phone.replace(/[\s.\-]/g, "");
  if (!/^\+?\d{9,15}$/.test(digits)) return { err: "Please enter a valid phone number." };
  data.phone = digits;
  const wilaya = findWilaya(data.wilaya, data.baladiya);
  if (!wilaya) return { err: "Please choose your wilaya and baladiya." };
  if (!DELIVERY_METHODS.includes(data.delivery_method)) return { err: "Please choose a delivery method." };
  // L'adresse n'est pas nécessaire pour un retrait au bureau du livreur.
  if (data.delivery_method === "home" && data.address.length < 5) return { err: "Please enter your full delivery address." };
  data.delivery_fee = deliveryFee(data.wilaya, data.delivery_method);
  data.wilaya = `${wilaya.code} ${wilaya.name}`;  // texte lisible enregistré en base
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return { err: "Please enter a valid email address." };
  return { data };
}

/** Regroupe les lignes du panier par produit et valide les quantités. */
function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) return { err: "Your cart is empty." };
  const map = new Map();
  for (const it of items) {
    const id = toInt(it?.id, 1);
    const qty = toInt(it?.qty, 1, MAX_QTY_PER_ITEM);
    if (id === null || qty === null) return { err: "Invalid cart item." };
    map.set(id, Math.min((map.get(id) || 0) + qty, MAX_QTY_PER_ITEM));
  }
  if (map.size > MAX_ITEMS_PER_ORDER) return { err: "Too many different items in the cart." };
  return { data: [...map].map(([id, qty]) => ({ id, qty })) };
}

/** Relit le stock des produits et renvoie le premier article en manque, s'il y en a un. */
async function findShortage(env, items) {
  const ids = items.map((i) => i.id);
  const { results } = await env.DB.prepare(
    `SELECT id, name, stock, active FROM products WHERE id IN (${placeholders(ids.length)})`
  ).bind(...ids).run();
  const byId = new Map(results.map((p) => [p.id, p]));
  for (const it of items) {
    const p = byId.get(it.id);
    if (!p || !p.active) return { id: it.id, name: p?.name || "Produit", available: 0 };
    if (p.stock < it.qty) return { id: p.id, name: p.name, available: p.stock };
  }
  return null;
}

/**
 * POST /api/orders  { customer: {...}, items: [{ id, qty }] }
 * Les prix et les stocks sont relus en base : ceux du navigateur ne sont jamais utilisés.
 */
export async function createOrder(request, env) {
  const body = await readJson(request);
  const cust = validateCustomer(body?.customer);
  if (cust.err) return error(cust.err);
  const norm = normalizeItems(body?.items);
  if (norm.err) return error(norm.err);
  const items = norm.data;

  // 1. Lecture des produits (prix et stock à jour)
  const ids = items.map((i) => i.id);
  const { results } = await env.DB.prepare(
    `SELECT id, name, price, stock FROM products WHERE active = 1 AND id IN (${placeholders(ids.length)})`
  ).bind(...ids).run();
  const products = new Map(results.map((p) => [p.id, p]));

  // 2. Vérification préalable (message clair dans le cas courant)
  let subtotal = 0;
  for (const it of items) {
    const p = products.get(it.id);
    if (!p) return error("An item in your cart is no longer available.", 409, { productId: it.id, available: 0 });
    if (p.stock < it.qty) {
      return error(`Not enough stock for “${p.name}” (${p.stock} left).`, 409, {
        productId: p.id,
        available: p.stock,
      });
    }
    subtotal += p.price * it.qty;
  }

  // 3. Écriture en une seule transaction (env.DB.batch).
  //    Le numéro définitif CMD-000123 dépend de l'id, inconnu avant l'insertion :
  //    on insère avec un numéro temporaire unique, qui sert aussi à relier les lignes.
  const c = cust.data;
  const total = subtotal + c.delivery_fee; // frais relus côté serveur, jamais ceux du navigateur
  const tmp = `TMP-${crypto.randomUUID()}`;
  const statements = [
    env.DB.prepare(
      `INSERT INTO orders (order_number, first_name, last_name, phone, address, wilaya, baladiya, delivery_method, delivery_fee, email, note, total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(tmp, c.first_name, c.last_name, c.phone, c.address, c.wilaya, c.baladiya, c.delivery_method, c.delivery_fee, c.email, c.note, total),
  ];
  for (const it of items) {
    const p = products.get(it.id);
    statements.push(
      env.DB.prepare(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price)
         VALUES ((SELECT id FROM orders WHERE order_number = ?), ?, ?, ?, ?)`
      ).bind(tmp, p.id, p.name, it.qty, p.price),
      // Si le stock passe sous zéro, la contrainte CHECK (stock >= 0) échoue
      // et TOUT le batch est annulé : aucune commande, aucun stock modifié.
      env.DB.prepare("UPDATE products SET stock = stock - ? WHERE id = ?").bind(it.qty, p.id)
    );
  }
  statements.push(
    env.DB.prepare(
      `UPDATE orders SET order_number = 'CMD-' || printf('%06d', id)
       WHERE order_number = ? RETURNING order_number`
    ).bind(tmp)
  );

  let batchResults;
  try {
    batchResults = await env.DB.batch(statements);
  } catch (e) {
    if (String(e?.message || e).includes("CHECK constraint failed")) {
      // Un autre client a acheté la même pièce entre-temps : on dit laquelle.
      const short = await findShortage(env, items);
      const name = short?.name || "an item";
      return error(`Not enough stock for “${name}”. Your cart has been updated.`, 409, {
        productId: short?.id,
        available: short?.available ?? 0,
      });
    }
    throw e;
  }

  const orderNumber = batchResults.at(-1).results[0].order_number;
  return json({ ok: true, orderNumber, subtotal, deliveryFee: c.delivery_fee, total }, 201);
}

// ===================== ADMIN =====================

/** GET /api/admin/orders?status=&page= → commandes avec leurs articles + compteurs par statut. */
export async function adminListOrders(request, env) {
  const p = new URL(request.url).searchParams;
  const status = p.get("status");
  const filter = STATUS_SLUGS.includes(status);
  const page = toInt(p.get("page"), 1, 10000) || 1;

  const whereSql = filter ? "WHERE status = ?" : "";
  const params = filter ? [status] : [];

  const [ordersRes, countsRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT * FROM orders ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`
    ).bind(...params, ADMIN_PAGE_SIZE, (page - 1) * ADMIN_PAGE_SIZE),
    env.DB.prepare("SELECT status, COUNT(*) AS n FROM orders GROUP BY status"),
  ]);

  const orders = ordersRes.results;
  if (orders.length) {
    const ids = orders.map((o) => o.id);
    const { results: items } = await env.DB.prepare(
      `SELECT order_id, product_id, product_name, quantity, unit_price
       FROM order_items WHERE order_id IN (${placeholders(ids.length)}) ORDER BY id`
    ).bind(...ids).run();
    const byOrder = new Map(orders.map((o) => [o.id, (o.items = [])]));
    for (const it of items) byOrder.get(it.order_id)?.push(it);
  }

  const counts = Object.fromEntries(countsRes.results.map((r) => [r.status, r.n]));
  const totalForFilter = filter ? counts[status] || 0 : Object.values(counts).reduce((a, b) => a + b, 0);

  return json({
    items: orders,
    counts,
    statuses: STATUSES,
    page,
    pages: Math.max(1, Math.ceil(totalForFilter / ADMIN_PAGE_SIZE)),
  });
}

/**
 * PATCH /api/admin/orders/:id/status  { status }
 * Annuler une commande remet les quantités en stock ;
 * la « dés-annuler » les retire à nouveau (refusé si le stock ne suffit plus).
 */
export async function updateOrderStatus(request, env, id) {
  const body = await readJson(request);
  const status = body?.status;
  if (!STATUS_SLUGS.includes(status)) return error("Statut invalide.");

  const order = await env.DB.prepare("SELECT id, status FROM orders WHERE id = ?").bind(id).first();
  if (!order) return error("Commande introuvable.", 404);
  if (order.status === status) return json({ ok: true, status });

  const statements = [
    env.DB.prepare("UPDATE orders SET status = ? WHERE id = ? AND status = ?").bind(status, id, order.status),
  ];

  const cancelling = status === "annulee";
  const restoring = order.status === "annulee";
  if (cancelling || restoring) {
    const { results: items } = await env.DB.prepare(
      "SELECT product_id, quantity FROM order_items WHERE order_id = ?"
    ).bind(id).run();
    const sign = cancelling ? "+" : "-";
    for (const it of items) {
      statements.push(
        env.DB.prepare(`UPDATE products SET stock = stock ${sign} ? WHERE id = ?`).bind(it.quantity, it.product_id)
      );
    }
  }

  try {
    await env.DB.batch(statements);
  } catch (e) {
    if (String(e?.message || e).includes("CHECK constraint failed")) {
      return error("Stock insuffisant pour réactiver cette commande annulée.", 409);
    }
    throw e;
  }
  return json({ ok: true, status });
}
