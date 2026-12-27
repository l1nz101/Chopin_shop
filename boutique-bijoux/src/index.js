// =========================================================
// Point d'entrée du Worker : routeur de l'API.
// Les fichiers de public/ sont servis automatiquement par Cloudflare
// (configuration "assets") ; seules les autres requêtes arrivent ici.
// =========================================================

import { json, error, toInt } from "./utils.js";
import { isAdmin, login, logout } from "./auth.js";
import {
  getMeta, getHome, listProducts, getProduct, getCartProducts,
  adminListProducts, adminGetProduct, createProduct, updateProduct, updateStock, deleteProduct,
} from "./products.js";
import { getDelivery } from "./delivery.js";
import { subscribe } from "./newsletter.js";
import { createOrder, adminListOrders, updateOrderStatus } from "./orders.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method;

    // Toute route inconnue hors /api → page 404 simple.
    if (!path.startsWith("/api/")) {
      return new Response(notFoundPage(), { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }

    // Protection CSRF : une requête qui modifie des données doit venir du site lui-même.
    if (method !== "GET" && method !== "HEAD") {
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) return error("Origine non autorisée.", 403);
    }

    try {
      return await route(request, env, path, method);
    } catch (e) {
      console.error(e);
      return error("Erreur interne du serveur.", 500);
    }
  },
};

async function route(request, env, path, method) {
  // Découpe "/api/admin/products/12/stock" → ["admin", "products", "12", "stock"]
  const seg = path.split("/").slice(2);

  // ---------- Routes publiques ----------
  if (seg[0] !== "admin") {
    if (method === "GET" && path === "/api/meta") return getMeta(env);
    if (method === "GET" && path === "/api/home") return getHome(env);
    if (method === "GET" && path === "/api/delivery") return getDelivery();
    if (method === "POST" && path === "/api/newsletter") return subscribe(request, env);
    if (method === "GET" && path === "/api/products") return listProducts(request, env);
    if (method === "GET" && seg[0] === "products" && seg.length === 2) {
      const id = toInt(seg[1], 1);
      return id ? getProduct(env, id) : error("Produit introuvable.", 404);
    }
    if (method === "GET" && path === "/api/cart") return getCartProducts(request, env);
    if (method === "POST" && path === "/api/orders") return createOrder(request, env);
    return error("Route introuvable.", 404);
  }

  // ---------- Connexion / déconnexion ----------
  if (method === "POST" && path === "/api/admin/login") return login(request, env);
  if (method === "POST" && path === "/api/admin/logout") return logout(request);

  // ---------- Toutes les autres routes admin exigent une session ----------
  if (!(await isAdmin(request, env))) return error("Non autorisé.", 401);

  if (method === "GET" && path === "/api/admin/me") return json({ ok: true });

  // Produits
  if (seg[1] === "products") {
    if (seg.length === 2) {
      if (method === "GET") return adminListProducts(env);
      if (method === "POST") return createProduct(request, env);
    }
    const id = toInt(seg[2], 1);
    if (!id) return error("Produit introuvable.", 404);
    if (seg.length === 3) {
      if (method === "GET") return adminGetProduct(env, id);
      if (method === "PUT") return updateProduct(request, env, id);
      if (method === "DELETE") return deleteProduct(env, id);
    }
    if (seg.length === 4 && seg[3] === "stock" && method === "PATCH") return updateStock(request, env, id);
  }

  // Commandes
  if (seg[1] === "orders") {
    if (seg.length === 2 && method === "GET") return adminListOrders(request, env);
    const id = toInt(seg[2], 1);
    if (id && seg.length === 4 && seg[3] === "status" && method === "PATCH") {
      return updateOrderStatus(request, env, id);
    }
  }

  return error("Route introuvable.", 404);
}

function notFoundPage() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Page not found — Chopin Shop</title>
<link rel="stylesheet" href="/css/style.css"></head>
<body><main class="container empty-state"><h1>Page not found</h1>
<p>This page doesn't exist or has moved.</p><a class="btn btn-primary" href="/">Back to the shop</a></main></body></html>`;
}
