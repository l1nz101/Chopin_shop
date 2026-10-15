// Petites fonctions utilitaires du Worker.

/** Réponse JSON avec le bon en-tête et sans mise en cache. */
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

/** Réponse d'erreur JSON standard : { error: "message" }. */
export function error(message, status = 400, extra = {}) {
  return json({ error: message, ...extra }, status);
}

/** Lit le corps JSON d'une requête ; renvoie null s'il est invalide. */
export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Nettoie une chaîne : type, espaces, longueur maximale. */
export function cleanString(value, max) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

/** Convertit en entier ; renvoie null si ce n'est pas un entier valide entre min et max. */
export function toInt(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

/** Construit "?, ?, ?" pour une clause IN avec n valeurs (les valeurs passent par bind). */
export function placeholders(n) {
  return Array(n).fill("?").join(", ");
}
