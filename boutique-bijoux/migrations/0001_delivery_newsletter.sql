-- Livraison par wilaya / baladiya + inscriptions à la newsletter.
-- Appliquée une seule fois par : npx wrangler d1 migrations apply boutique-db --remote
ALTER TABLE orders ADD COLUMN baladiya        TEXT    NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN delivery_method TEXT    NOT NULL DEFAULT 'home';
ALTER TABLE orders ADD COLUMN delivery_fee    INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS subscribers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email      TEXT    NOT NULL UNIQUE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
