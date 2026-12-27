// Routes des produits : catalogue public + gestion admin.

import { json, error, readJson, cleanString, toInt, placeholders } from "./utils.js";
import { CATEGORIES, HOME_ITEMS, PAGE_SIZE, MAX_IMAGES } from "./config.js";

const CATEGORY_SLUGS = CATEGORIES.map((c) => c.slug);

// Sous-requête : public_id de la photo principale (position la plus basse).
const FIRST_IMAGE = `(SELECT image_id FROM product_images pi
                      WHERE pi.product_id = p.id
                      ORDER BY pi.position, pi.id LIMIT 1) AS image`;

// Tris autorisés (liste blanche : la valeur de l'URL n'entre jamais dans le SQL).
const SORTS = {
  new: "p.created_at DESC, p.id DESC",
  price_asc: "p.price ASC, p.id DESC",
  price_desc: "p.price DESC, p.id DESC",
};

// ===================== PUBLIC =====================

/** GET /api/meta : catégories + matières disponibles (pour les filtres). */
export async function getMeta(env) {
  const { results } = await env.DB.prepare(
    "SELECT DISTINCT material FROM products WHERE active = 1 AND material <> '' ORDER BY material"
  ).run();
  return json({ categories: CATEGORIES, materials: results.map((r) => r.material) });
}

/** GET /api/home : pour chaque catégorie non vide, ses derniers produits (en stock d'abord). */
export async function getHome(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, name, price, category, material, stock, image, total FROM (
       SELECT p.id, p.name, p.price, p.category, p.material, p.stock, ${FIRST_IMAGE},
              COUNT(*) OVER (PARTITION BY p.category) AS total,
              ROW_NUMBER() OVER (
                PARTITION BY p.category
                ORDER BY (p.stock > 0) DESC, p.created_at DESC, p.id DESC
              ) AS rank
       FROM products p WHERE p.active = 1
     ) WHERE rank <= ? ORDER BY rank`
  ).bind(HOME_ITEMS).run();

  const sections = CATEGORIES
    .map((c) => ({ ...c, items: results.filter((r) => r.category === c.slug) }))
    .filter((c) => c.items.length > 0);
  return json({ sections });
}

/**
 * GET /api/products?category=&material=&min=&max=&q=&sort=&page=
 * Catalogue filtré, trié et paginé (24 par page).
 */
export async function listProducts(request, env) {
  const p = new URL(request.url).searchParams;
  const where = ["p.active = 1"];
  const params = [];

  const category = p.get("category");
  if (category && CATEGORY_SLUGS.includes(category)) {
    where.push("p.category = ?");
    params.push(category);
  }
  const material = cleanString(p.get("material") || "", 60);
  if (material) {
    where.push("p.material = ?");
    params.push(material);
  }
  const min = toInt(p.get("min"), 0);
  if (min !== null) {
    where.push("p.price >= ?");
    params.push(min);
  }
  const max = toInt(p.get("max"), 0);
  if (max !== null) {
    where.push("p.price <= ?");
    params.push(max);
  }
  const q = cleanString(p.get("q") || "", 60);
  if (q) {
    // Les caractères spéciaux de LIKE (% et _) sont échappés.
    where.push("p.name LIKE ? ESCAPE '\\'");
    params.push(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
  }

  const orderBy = SORTS[p.get("sort")] || SORTS.new;
  const page = toInt(p.get("page"), 1, 10000) || 1;
  const whereSql = where.join(" AND ");

  const [countRes, listRes] = await env.DB.batch([
    env.DB.prepare(`SELECT COUNT(*) AS total FROM products p WHERE ${whereSql}`).bind(...params),
    env.DB.prepare(
      `SELECT p.id, p.name, p.price, p.category, p.material, p.stock, ${FIRST_IMAGE}
       FROM products p WHERE ${whereSql}
       ORDER BY ${orderBy} LIMIT ? OFFSET ?`
    ).bind(...params, PAGE_SIZE, (page - 1) * PAGE_SIZE),
  ]);

  const total = countRes.results[0]?.total || 0;
  return json({
    items: listRes.results,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  });
}

/** GET /api/products/:id → fiche produit avec toutes ses photos. */
export async function getProduct(env, id) {
  const [prodRes, imgRes] = await env.DB.batch([
    env.DB.prepare(
      "SELECT id, name, description, price, category, material, stock FROM products WHERE id = ? AND active = 1"
    ).bind(id),
    env.DB.prepare("SELECT image_id FROM product_images WHERE product_id = ? ORDER BY position, id").bind(id),
  ]);
  const product = prodRes.results[0];
  if (!product) return error("Product not found.", 404);
  product.images = imgRes.results.map((r) => r.image_id);
  return json(product);
}

/** GET /api/cart?ids=1,2,3 → infos à jour (prix, stock) des produits du panier. */
export async function getCartProducts(request, env) {
  const raw = new URL(request.url).searchParams.get("ids") || "";
  const ids = [...new Set(raw.split(",").map((s) => toInt(s, 1)).filter((n) => n !== null))].slice(0, 50);
  if (ids.length === 0) return json({ items: [] });

  const { results } = await env.DB.prepare(
    `SELECT p.id, p.name, p.price, p.category, p.stock, ${FIRST_IMAGE}
     FROM products p WHERE p.active = 1 AND p.id IN (${placeholders(ids.length)})`
  ).bind(...ids).run();
  return json({ items: results });
}

// ===================== ADMIN =====================

/** Valide les données d'un produit envoyées par le formulaire admin. */
function validateProduct(body) {
  const name = cleanString(body?.name, 120);
  const description = cleanString(body?.description, 2000);
  const price = toInt(body?.price, 0, 100_000_000);
  const category = body?.category;
  const material = cleanString(body?.material, 60);
  const stock = toInt(body?.stock, 0, 100_000);
  const images = Array.isArray(body?.images) ? body.images : [];

  if (!name) return { err: "Le nom est obligatoire." };
  if (price === null) return { err: "Prix invalide (nombre entier positif attendu)." };
  if (!CATEGORY_SLUGS.includes(category)) return { err: "Catégorie invalide." };
  if (stock === null) return { err: "Stock invalide (nombre entier positif attendu)." };
  if (images.length > MAX_IMAGES) return { err: `${MAX_IMAGES} photos maximum.` };
  // Un public_id Cloudinary : lettres, chiffres, tirets, underscores, slashs, points.
  if (!images.every((id) => typeof id === "string" && /^[A-Za-z0-9_\-/.]{1,255}$/.test(id))) {
    return { err: "Identifiant de photo invalide." };
  }
  return { data: { name, description, price, category, material, stock, images } };
}

/** Requêtes d'insertion des photos d'un produit, dans l'ordre reçu. */
function imageStatements(env, productId, images) {
  return images.map((imageId, position) =>
    env.DB.prepare("INSERT INTO product_images (product_id, image_id, position) VALUES (?, ?, ?)")
      .bind(productId, imageId, position)
  );
}

/** GET /api/admin/products → tous les produits actifs (pour les tableaux admin). */
export async function adminListProducts(env) {
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.name, p.price, p.category, p.material, p.stock, p.created_at, ${FIRST_IMAGE}
     FROM products p WHERE p.active = 1 ORDER BY p.created_at DESC, p.id DESC LIMIT 1000`
  ).run();
  return json({ items: results });
}

/** GET /api/admin/products/:id → produit complet pour le formulaire de modification. */
export async function adminGetProduct(env, id) {
  return getProduct(env, id);
}

/** POST /api/admin/products → création. */
export async function createProduct(request, env) {
  const { data, err } = validateProduct(await readJson(request));
  if (err) return error(err);

  const row = await env.DB.prepare(
    `INSERT INTO products (name, description, price, category, material, stock)
     VALUES (?, ?, ?, ?, ?, ?) RETURNING id`
  ).bind(data.name, data.description, data.price, data.category, data.material, data.stock).first();

  if (data.images.length) {
    try {
      await env.DB.batch(imageStatements(env, row.id, data.images));
    } catch (e) {
      // Si l'enregistrement des photos échoue, on retire le produit pour ne rien laisser à moitié.
      await env.DB.prepare("DELETE FROM products WHERE id = ?").bind(row.id).run();
      throw e;
    }
  }
  return json({ ok: true, id: row.id }, 201);
}

/** PUT /api/admin/products/:id → modification complète (photos comprises), en une transaction. */
export async function updateProduct(request, env, id) {
  const { data, err } = validateProduct(await readJson(request));
  if (err) return error(err);

  const exists = await env.DB.prepare("SELECT id FROM products WHERE id = ? AND active = 1").bind(id).first();
  if (!exists) return error("Produit introuvable.", 404);

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE products SET name = ?, description = ?, price = ?, category = ?, material = ?, stock = ?
       WHERE id = ?`
    ).bind(data.name, data.description, data.price, data.category, data.material, data.stock, id),
    env.DB.prepare("DELETE FROM product_images WHERE product_id = ?").bind(id),
    ...imageStatements(env, id, data.images),
  ]);
  return json({ ok: true });
}

/** PATCH /api/admin/products/:id/stock  { stock } → modification rapide du stock. */
export async function updateStock(request, env, id) {
  const body = await readJson(request);
  const stock = toInt(body?.stock, 0, 100_000);
  if (stock === null) return error("Stock invalide.");
  const res = await env.DB.prepare("UPDATE products SET stock = ? WHERE id = ? AND active = 1").bind(stock, id).run();
  if (!res.meta.changes) return error("Produit introuvable.", 404);
  return json({ ok: true, stock });
}

/** DELETE /api/admin/products/:id → suppression logique (garde l'historique des commandes). */
export async function deleteProduct(env, id) {
  const res = await env.DB.prepare("UPDATE products SET active = 0 WHERE id = ? AND active = 1").bind(id).run();
  if (!res.meta.changes) return error("Produit introuvable.", 404);
  return json({ ok: true });
}
