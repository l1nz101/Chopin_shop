-- =========================================================
-- Données de démonstration (facultatif), pour tester en local :
--   npx wrangler d1 execute boutique-db --local --file=./seed.sql
-- Ces produits n'ont pas de photo : le site affiche une image neutre.
-- Ajoute les vraies photos depuis le panneau admin.
-- =========================================================

INSERT INTO products (name, description, price, category, material, stock, created_at) VALUES
  ('Bague Olivia',       'Fine bague ornée d''une petite pierre verte.',          3500, 'bagues',          'Argent 925',   12, datetime('now', '-9 days')),
  ('Bague Jasmin',       'Anneau ajouré inspiré des fleurs de jasmin.',           4200, 'bagues',          'Plaqué or',     2, datetime('now', '-8 days')),
  ('Collier Perle d''eau','Perle d''eau douce sur chaîne fine.',                  5900, 'colliers',        'Argent 925',    6, datetime('now', '-7 days')),
  ('Collier Lune',       'Pendentif croissant de lune martelé.',                  4800, 'colliers',        'Acier inoxydable', 0, datetime('now', '-6 days')),
  ('Bracelet Jonc',      'Jonc ouvert, finition brossée.',                         3900, 'bracelets',       'Plaqué or',     9, datetime('now', '-5 days')),
  ('Bracelet Perles',    'Perles de verre tons sauge et sable.',                   2500, 'bracelets',       'Perles de verre', 15, datetime('now', '-4 days')),
  ('Créoles Mila',       'Petites créoles torsadées, légères au quotidien.',       2900, 'boucles-oreilles','Acier inoxydable', 1, datetime('now', '-3 days')),
  ('Puces Étoile',       'Puces d''oreilles en forme d''étoile.',                   1800, 'boucles-oreilles','Argent 925',    20, datetime('now', '-2 days'));
