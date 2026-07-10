# Déployer SnapFit (GitHub + Railway)

SnapFit est maintenant une vraie application : un serveur Node/Express qui sert l'app,
gère les **comptes**, la **synchronisation** de la garde-robe (base Postgres) et les
**suggestions par IA**. On la met en ligne sur **Railway**, avec le code sur **GitHub**.

## Structure du projet

```
/ (racine du dépôt)
├── server.js               ← serveur (app + API + IA)
├── db.js                   ← base de données Postgres
├── package.json            ← dépendances
├── .env.example            ← modèle de variables
├── .gitignore
└── public/                 ← le frontend (PWA)
    ├── index.html
    ├── manifest.webmanifest
    ├── sw.js
    └── icônes .png
```

---

## Étape 1 — Mettre le code sur GitHub

1. Va sur https://github.com → connecte-toi.
2. **New repository** → nomme-le `snapfit` → **Public** (ou Private) → **Create**.
3. Sur la page du dépôt vide : **Add file → Upload files**.
4. Glisse **tout le contenu du dossier** (le fichier `server.js`, `package.json`, etc.
   **et le dossier `public/` avec ses fichiers**). ⚠️ Ne mets pas `node_modules`.
5. **Commit changes**.

> Astuce : si tu préfères, tu peux aussi utiliser GitHub Desktop pour glisser tout le dossier d'un coup.

---

## Étape 2 — Créer le projet sur Railway

1. Va sur https://railway.app → connecte-toi (tu peux utiliser ton compte GitHub).
2. **New Project** → **Deploy from GitHub repo** → choisis `snapfit`.
3. Railway détecte Node.js et lance un premier déploiement automatiquement.
   (Il exécute `npm install` puis `npm start`.)

## Étape 3 — Ajouter la base de données

1. Dans ton projet Railway : **New** (ou **+ Create**) → **Database** → **Add PostgreSQL**.
2. Railway crée la base et injecte automatiquement la variable `DATABASE_URL`
   dans ton service. Rien d'autre à faire — les tables se créent toutes seules au démarrage.

## Étape 4 — Régler les variables d'environnement

Dans le service SnapFit → onglet **Variables** → ajoute :

| Variable | Valeur |
|---|---|
| `JWT_SECRET` | une longue chaîne aléatoire (invente-la, ex. 40 caractères) |
| `ANTHROPIC_API_KEY` | ta clé API IA (voir Étape 5). *Optionnel* |
| `AI_MODEL` | `claude-haiku-4-5-20251001` (optionnel) |

`DATABASE_URL` est déjà là (ajoutée par Postgres). `PORT` est géré par Railway.

Après avoir ajouté les variables, Railway **redéploie** automatiquement.

## Étape 5 — (Optionnel) Activer la vraie IA

Les suggestions IA nécessitent une clé API Anthropic :

1. Va sur https://console.anthropic.com → **API Keys** → **Create Key**.
2. Copie la clé (commence par `sk-ant-...`) et colle-la dans `ANTHROPIC_API_KEY` (Étape 4).
3. ⚠️ L'usage de l'IA est **payant à la consommation** (quelques centimes par lot de suggestions).

Sans clé, le bouton « Suggestions IA » bascule automatiquement sur le **moteur de style local**
(gratuit, hors-ligne). L'app fonctionne parfaitement sans IA.

## Étape 6 — Obtenir l'adresse publique

1. Service SnapFit → onglet **Settings** → section **Networking** → **Generate Domain**.
2. Tu obtiens une adresse du type `https://snapfit-production.up.railway.app`.
3. Ouvre-la sur ton téléphone.

## Étape 7 — Installer sur le téléphone

1. Ouvre l'adresse Railway dans **Safari** (iPhone) ou **Chrome** (Android).
2. **Android** : bouton **⬇ Installer** en haut, ou menu `⋮` → **Ajouter à l'écran d'accueil**.
3. **iPhone** : bouton **Partager** → **Sur l'écran d'accueil**.
4. Va dans l'onglet **Compte** → crée un compte → ta garde-robe se synchronise.
   Répète la connexion sur ton ordi pour retrouver les mêmes vêtements.

---

## Résumé du fonctionnement

- **Sans compte** : l'app marche seule, garde-robe stockée sur l'appareil.
- **Avec compte** : garde-robe synchronisée entre tous tes appareils (Postgres).
- **Suggestions IA** : si la clé est configurée, l'IA compose et explique les tenues ;
  sinon, le moteur local prend le relais automatiquement.
- **Mises à jour** : pousse tes changements sur GitHub → Railway redéploie tout seul.

## Test en local (facultatif, pour développeurs)

```
npm install
cp .env.example .env      # renseigne DATABASE_URL (une base Postgres locale) et JWT_SECRET
npm start                 # http://localhost:3000
```
