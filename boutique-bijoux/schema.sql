-- =========================================================
-- Schéma de la base D1 de la boutique de bijoux
-- Exécution :
--   npx wrangler d1 execute boutique-db --local  --file=./schema.sql
--   npx wrangler d1 execute boutique-db --remote --file=./schema.sql
-- Les changements plus récents (livraison, newsletter) sont dans migrations/.
-- `npm run db:local` et `npm run db:remote` appliquent les deux.
-- Les prix sont des entiers dans la plus petite unité de la devise
-- (pour le dinar : 1 = 1 DA).
-- =========================================================

PRAGMA foreign_keys = ON;

-- Produits ------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  price       INTEGER NOT NULL CHECK (price >= 0),
  category    TEXT    NOT NULL,
  material    TEXT    NOT NULL DEFAULT '',
  -- La contrainte CHECK empêche tout stock négatif :
  -- c'est elle qui fait échouer (et annuler) une commande si le stock manque.
  stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  active      INTEGER NOT NULL DEFAULT 1,          -- 0 = supprimé (suppression logique)
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_products_category   ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_material   ON products(material);
CREATE INDEX IF NOT EXISTS idx_products_price      ON products(price);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON products(created_at);

-- Photos des produits (public_id Cloudinary) ---------------
CREATE TABLE IF NOT EXISTS product_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_id   TEXT    NOT NULL,                     -- public_id Cloudinary
  position   INTEGER NOT NULL DEFAULT 0            -- 0 = photo principale
);

CREATE INDEX IF NOT EXISTS idx_images_product ON product_images(product_id, position);

-- Commandes -------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT    NOT NULL UNIQUE,            -- ex. CMD-000123
  first_name   TEXT    NOT NULL,
  last_name    TEXT    NOT NULL,
  phone        TEXT    NOT NULL,
  address      TEXT    NOT NULL,
  wilaya       TEXT    NOT NULL,
  email        TEXT    NOT NULL DEFAULT '',
  note         TEXT    NOT NULL DEFAULT '',
  total        INTEGER NOT NULL,
  status       TEXT    NOT NULL DEFAULT 'en_attente'
               CHECK (status IN ('en_attente','confirmee','expediee','livree','annulee')),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_status     ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);

-- Lignes de commande ---------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id     INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id   INTEGER NOT NULL REFERENCES products(id),
  product_name TEXT    NOT NULL,                   -- copie du nom au moment de la commande
  quantity     INTEGER NOT NULL CHECK (quantity > 0),
  unit_price   INTEGER NOT NULL                    -- copie du prix au moment de la commande
);

CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
