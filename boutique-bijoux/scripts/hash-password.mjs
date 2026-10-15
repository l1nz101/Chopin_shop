// Génère le hash PBKDF2 du mot de passe admin.
// Usage : npm run hash -- "mon-mot-de-passe"
// Colle le résultat dans .dev.vars (local) et dans le secret ADMIN_PASSWORD_HASH (production).
import { pbkdf2Sync, randomBytes } from "node:crypto";

const password = process.argv[2];
if (!password || password.length < 10) {
  console.error('Usage : npm run hash -- "mot-de-passe-d-au-moins-10-caracteres"');
  process.exit(1);
}

// 100 000 itérations : c'est le maximum accepté par Web Crypto dans les Workers.
const ITERATIONS = 100000;
const salt = randomBytes(16);
const hash = pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256");

console.log(`pbkdf2$${ITERATIONS}$${salt.toString("base64")}$${hash.toString("base64")}`);
