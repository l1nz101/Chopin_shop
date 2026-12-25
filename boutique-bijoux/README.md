# Boutique de bijoux — Cloudflare Workers + D1 + Cloudinary

Site e-commerce complet (catalogue, filtres, panier, commande avec paiement à la livraison, panneau admin), 100 % sur des offres gratuites, sans carte bancaire.

- **Front** : HTML, CSS, JavaScript vanilla (dossier `public/`)
- **Back-end** : un Cloudflare Worker (`src/`) qui sert les pages et l'API `/api/...`
- **Base de données** : Cloudflare D1 (SQLite)
- **Photos** : Cloudinary (upload depuis l'admin, seul le `public_id` est stocké en base)

---

## Arborescence

```
boutique-bijoux/
├── wrangler.jsonc          Configuration du Worker (liaison D1 "DB", dossier public/)
├── package.json            Scripts npm (dev, deploy, db, hash)
├── schema.sql              Tables, contraintes et index D1
├── migrations/             Évolutions de la base (livraison, newsletter)
├── seed.sql                Produits de démonstration (facultatif, en local)
├── .dev.vars.example       Modèle des secrets pour le développement local
├── scripts/
│   └── hash-password.mjs   Génère le hash du mot de passe admin
├── src/                    Back-end (Worker)
│   ├── index.js            Routeur de l'API + protection CSRF
│   ├── auth.js             Connexion admin, cookie de session signé
│   ├── products.js         Catalogue public + CRUD produits admin
│   ├── orders.js           Création de commande (transaction) + gestion admin
│   ├── delivery.js         ← À ADAPTER : frais de livraison par wilaya
│   ├── newsletter.js       Inscriptions à la newsletter
│   ├── config.js           Catégories, statuts, limites
│   └── utils.js            Réponses JSON, validation
└── public/                 Front (servi tel quel)
    ├── index.html          Accueil : catégories + 4 produits par catégorie
    ├── shop.html           Boutique : tous les produits, filtres, recherche (/shop)
    ├── produit.html        Fiche produit (/produit?id=…)
    ├── panier.html         Panier
    ├── commande.html       Formulaire de commande
    ├── confirmation.html   Confirmation avec numéro de commande
    ├── admin.html          Panneau admin
    ├── _headers            En-têtes de sécurité
    ├── css/style.css       Charte (variables de couleur dans :root)
    ├── css/admin.css       Styles spécifiques à l'admin
    ├── data/wilayas.json   58 wilayas et leurs 1 541 communes (source : github.com/othmanus/algeria-cities)
    ├── fonts/, img/        Polices (Fraunces, DM Sans) et petits dessins
    └── js/
        ├── config.js       ← À ADAPTER : cloud name Cloudinary, devise, nom
        ├── utils.js        HTML échappé, prix, URL d'images, appels API
        ├── cart.js         Panier (localStorage)
        ├── cart-sync.js    Recharge prix et stock du panier depuis l'API
        ├── layout.js           Menu mobile et newsletter
        ├── home.js, cards.js, motifs.js   Accueil, cartes produits, dessins par catégorie
        ├── picker.js           Liste avec recherche (wilaya, baladiya)
        ├── catalogue.js, produit.js, panier.js, commande.js, confirmation.js
        └── admin.js        Panneau admin + widget Cloudinary
```

---

## Guide de mise en place

### 0. Prérequis
- [Node.js](https://nodejs.org) (version LTS). Vérifie avec `node -v`.
- Un compte [Cloudflare](https://dash.cloudflare.com/sign-up/workers-and-pages) et un compte [Cloudinary](https://cloudinary.com/users/register_free).

### 1. Cloudinary
1. Dans la console Cloudinary, note ton **Cloud name** (page d'accueil).
2. **Settings → Upload → Upload presets → Add upload preset** :
   - Nom : `boutique_produits`
   - Signing mode : **Unsigned**
   - Folder : `boutique/produits`
   - Formats autorisés : `jpg, png, webp` ; taille max : 5 Mo
3. Ouvre `public/js/config.js` et remplace `TON_CLOUD_NAME` par ton Cloud name.

### 2. Installer le projet
Dans un terminal, à la racine du projet :
```bash
npm install
npx wrangler login
```

### 3. Créer la base D1
```bash
npx wrangler d1 create boutique-db
```
Copie le `database_id` affiché dans `wrangler.jsonc` (à la place de `REMPLACE_PAR_TON_DATABASE_ID`). Puis crée les tables :
```bash
npm run db:local      # base locale, pour les tests
npm run db:remote     # base en ligne
npm run seed:local    # facultatif : 8 produits de démonstration en local
```

### 4. Créer l'accès admin
1. Génère le hash de ton mot de passe (10 caractères minimum) :
   ```bash
   npm run hash -- "ton-mot-de-passe-solide"
   ```
2. Génère un secret de session :
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. **En local** : copie `.dev.vars.example` en `.dev.vars` et remplis les 3 valeurs. Ce fichier ne doit jamais être partagé ni commité (il est dans `.gitignore`).
4. **En production** : définis les mêmes valeurs comme secrets Cloudflare :
   ```bash
   npx wrangler secret put ADMIN_EMAIL
   npx wrangler secret put ADMIN_PASSWORD_HASH
   npx wrangler secret put SESSION_SECRET
   ```

### 5. Tester en local
```bash
npm run dev
```
- Boutique : http://localhost:8787
- Admin : http://localhost:8787/admin

À tester : ajout d'un produit avec photos, filtres, panier, commande, changement de statut, annulation (le stock revient).

### 6. Mettre en ligne
```bash
npm run deploy
```
Cette commande met d'abord la base à jour (`migrations/`), puis publie le site. **N'utilise pas `wrangler deploy` seul** après avoir récupéré cette version : sans la mise à jour de la base, les commandes échoueraient. Si Cloudflare publie automatiquement depuis GitHub, lance `npx wrangler d1 migrations apply boutique-db --remote` avant de pousser le code, ou mets `npm run deploy` comme commande de déploiement.

Le terminal affiche l'adresse publique, du type `https://boutique-bijoux.<ton-sous-domaine>.workers.dev`. Fais une commande test sur cette adresse, puis supprime-la ou annule-la depuis l'admin.

---

## Personnaliser
- **Frais de livraison** : `DEFAULT_FEES` et `FEES_BY_WILAYA` dans `src/delivery.js`.
- **Inscrits à la newsletter** : `npx wrangler d1 execute boutique-db --remote --command "SELECT email, created_at FROM subscribers"`.
- **Nom de la boutique** : `public/js/config.js` (SHOP_NAME), le `<header>` de chaque page HTML et `wrangler.jsonc`.
- **Couleurs** : variables `:root` en haut de `public/css/style.css`.
- **Catégories** : `CATEGORIES` dans `src/config.js` (le front les récupère automatiquement).
- **Devise** : `CURRENCY` et `PRICE_DECIMALS` dans `public/js/config.js`. Les prix sont stockés en entiers dans la plus petite unité (1 = 1 DA ; pour l'euro, 2 décimales et 1 = 1 centime).
- **Seuil « Dernières pièces »** : `LOW_STOCK` dans `public/js/config.js` (3 par défaut).

---

## Fonctionnement et sécurité
- **Prix** : toujours relus en base au moment de la commande. Un prix modifié dans le navigateur est ignoré.
- **Stock** : la commande et la baisse de stock sont écrites dans une seule transaction (`env.DB.batch`). La contrainte `CHECK (stock >= 0)` fait échouer et annuler toute la commande si une pièce manque, même si deux clients commandent la dernière en même temps.
- **Annulation** : passer une commande à « Annulée » remet les articles en stock ; la réactiver les retire à nouveau (refusé si le stock ne suffit plus).
- **Admin** : cookie de session `HttpOnly`, `SameSite=Strict`, `Secure` (sauf sur `http://localhost`), signé en HMAC, valable 7 jours. Mot de passe vérifié en PBKDF2 (100 000 itérations, le maximum supporté par les Workers).
- **SQL** : toutes les valeurs passent par `.bind()`. Les tris et catégories sont des listes blanches.
- **HTML** : tout texte inséré dans les pages passe par la fonction `html```, qui l'échappe.
- **CSRF** : toute requête qui modifie des données doit venir du site lui-même (vérification de l'en-tête `Origin`).

### Limites connues
- La connexion admin n'a qu'un délai anti-essais en rafale. Pour aller plus loin, ajoute une règle de *rate limiting* gratuite sur `/api/admin/login` dans le tableau de bord Cloudflare, ou une protection Turnstile.
- Le preset Cloudinary non signé permet à quiconque connaît son nom d'envoyer des images sur ton compte. Le widget n'est chargé que sur la page admin, mais pour une protection complète il faudra passer à un upload signé par le Worker.
- **Sauvegarde** de la base, à faire régulièrement :
  ```bash
  npx wrangler d1 export boutique-db --remote --output=sauvegarde.sql
  ```

---

## Routes de l'API

| Méthode | Route | Accès | Rôle |
|---|---|---|---|
| GET | `/api/meta` | public | Catégories et matériaux |
| GET | `/api/products?category&material&min&max&q&sort&page` | public | Catalogue filtré (24 par page) |
| GET | `/api/products/:id` | public | Fiche produit + photos |
| GET | `/api/cart?ids=1,2,3` | public | Prix et stock à jour des articles du panier |
| GET | `/api/home` | public | 4 produits par catégorie pour l'accueil |
| GET | `/api/delivery` | public | Frais de livraison |
| POST | `/api/newsletter` | public | Inscription à la newsletter |
| POST | `/api/orders` | public | Création d'une commande |
| POST | `/api/admin/login` · `/api/admin/logout` | public | Connexion / déconnexion |
| GET | `/api/admin/me` | admin | Vérifie la session |
| GET · POST | `/api/admin/products` | admin | Liste · création |
| GET · PUT · DELETE | `/api/admin/products/:id` | admin | Détail · modification · suppression logique |
| PATCH | `/api/admin/products/:id/stock` | admin | Modification rapide du stock |
| GET | `/api/admin/orders?status&page` | admin | Commandes + compteurs par statut |
| PATCH | `/api/admin/orders/:id/status` | admin | Changement de statut |
