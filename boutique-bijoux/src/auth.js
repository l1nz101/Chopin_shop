// Authentification de l'admin unique.
//
// - Identifiants : secrets ADMIN_EMAIL et ADMIN_PASSWORD_HASH (format pbkdf2$iter$sel$hash).
// - Session : cookie HttpOnly signé en HMAC-SHA256 avec SESSION_SECRET.
//   Contenu du cookie : base64url({"exp": <timestamp>}) + "." + base64url(signature)
//   Le serveur ne stocke rien : il vérifie la signature et la date d'expiration.

import { json, error, readJson, cleanString } from "./utils.js";
import { SESSION_DAYS } from "./config.js";

const COOKIE_NAME = "admin_session";
const encoder = new TextEncoder();

// ---------- Encodages ----------
function toBase64Url(bytes) {
  let bin = "";
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  return fromBase64(b64 + "===".slice((b64.length + 3) % 4));
}
function fromBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Comparaison en temps constant (évite de révéler où deux valeurs diffèrent). */
function safeEqual(a, b) {
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// ---------- Mot de passe ----------
/** Vérifie un mot de passe contre un hash "pbkdf2$iterations$sel$hash". */
async function verifyPassword(password, stored) {
  const parts = (stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  const salt = fromBase64(parts[2]);
  const expected = fromBase64(parts[3]);

  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    expected.length * 8
  );
  return safeEqual(bits, expected);
}

// ---------- Session ----------
async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function createSessionToken(secret) {
  const exp = Date.now() + SESSION_DAYS * 24 * 3600 * 1000;
  const payload = toBase64Url(encoder.encode(JSON.stringify({ exp })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(sig)}`;
}

async function verifySessionToken(token, secret) {
  if (!token || !secret) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  try {
    const expected = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(payload));
    if (!safeEqual(expected, fromBase64Url(sig))) return false;
    const { exp } = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    return typeof exp === "number" && exp > Date.now();
  } catch {
    return false;
  }
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

/** Construit l'en-tête Set-Cookie. Secure partout sauf sur http://localhost (dev local). */
function sessionCookie(request, value, maxAge) {
  const url = new URL(request.url);
  const isLocalHttp = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  const secure = isLocalHttp ? "" : "; Secure";
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

// ---------- API publique du module ----------

/** true si la requête porte une session admin valide. */
export async function isAdmin(request, env) {
  return verifySessionToken(readCookie(request, COOKIE_NAME), env.SESSION_SECRET);
}

/** POST /api/admin/login  { email, password } */
export async function login(request, env) {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD_HASH || !env.SESSION_SECRET) {
    return error("Secrets admin non configurés sur le serveur.", 500);
  }
  const body = await readJson(request);
  const email = cleanString(body?.email, 200).toLowerCase();
  const password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";

  const emailOk = email === env.ADMIN_EMAIL.trim().toLowerCase();
  // On vérifie toujours le mot de passe, même si l'e-mail est faux,
  // pour que le temps de réponse ne révèle pas quel champ est incorrect.
  const passwordOk = await verifyPassword(password, env.ADMIN_PASSWORD_HASH);

  if (!emailOk || !passwordOk) {
    // Petit délai pour freiner les essais en rafale.
    await new Promise((r) => setTimeout(r, 800));
    return error("E-mail ou mot de passe incorrect.", 401);
  }

  const token = await createSessionToken(env.SESSION_SECRET);
  return json({ ok: true }, 200, {
    "Set-Cookie": sessionCookie(request, token, SESSION_DAYS * 24 * 3600),
  });
}

/** POST /api/admin/logout */
export function logout(request) {
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(request, "", 0) });
}
