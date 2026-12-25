// Inscription à la newsletter : enregistre l'e-mail dans la table subscribers.
import { json, error, readJson, cleanString } from "./utils.js";

/** POST /api/newsletter  { email } — même réponse si l'adresse est déjà inscrite. */
export async function subscribe(request, env) {
  const email = cleanString((await readJson(request))?.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error("Please enter a valid email address.");
  await env.DB.prepare("INSERT OR IGNORE INTO subscribers (email) VALUES (?)").bind(email).run();
  return json({ ok: true }, 201);
}
