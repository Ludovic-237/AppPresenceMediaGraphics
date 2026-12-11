# Backend MEDIA GRAPHICS

Socle Node.js/Express et PostgreSQL du backend.

## Déploiement cible

- Frontend PWA : Vercel, depuis la racine du dépôt.
- API Express : Render, avec le blueprint `backend/render.yaml`.
- PostgreSQL : Neon.

Dans les paramètres du projet Vercel, laissez **Root Directory** vide (racine du dépôt). Le frontend est un site statique; le backend Express ne doit pas être déployé par Vercel.

Dans Render, renseignez les variables secrètes `DATABASE_URL` (URL de connexion Neon avec SSL) et `FRONTEND_URL` (URL HTTPS exacte de la PWA sur Vercel, sans `/` final). Ne placez jamais ces valeurs dans le dépôt.

Renseignez aussi `SESSION_SECRET` avec une valeur aléatoire d’au moins 32 caractères et, pour créer l’administrateur au prochain démarrage, `ADMIN_INITIAL_PASSWORD` avec un mot de passe provisoire d’au moins 12 caractères. La commande de démarrage applique d’abord les migrations, puis crée le compte admin s’il n’existe pas encore. Pour créer ou réinitialiser l’admin sans Shell Render, lancez `npm run db:bootstrap-admin` depuis `backend` avec `DATABASE_URL`, `ADMIN_LOGIN_ID`, `ADMIN_DISPLAY_NAME` et `ADMIN_INITIAL_PASSWORD` configurés; définissez aussi `ADMIN_RESET_PASSWORD=true` uniquement si l’identifiant existe déjà. Après réussite, supprimez le mot de passe provisoire et le drapeau de réinitialisation de l’environnement utilisé. Le point de santé `/api/health` ne répond correctement que lorsque PostgreSQL est joignable.

## Routes API

- `POST /api/auth/login` — connexion avec `loginId` et `password`.
- `POST /api/auth/register` — inscription publique d’un compte membre avec `loginId`, `displayName`, `jobTitle` et un mot de passe d’au moins 12 caractères. Les comptes créés deviennent immédiatement actifs et apparaissent dans le registre du personnel.
- `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/password`.
- `GET /api/staff`, `POST /api/staff`, `DELETE /api/staff/:loginId` — réservées à l’administrateur. La création d’un membre exige un mot de passe initial d’au moins 12 caractères.
- `GET /api/attendance?date=AAAA-MM-JJ` — registre du jour pour l’administrateur, historique personnel pour un membre.
- `POST /api/attendance/arrival`, `POST /api/attendance/departure` — pointage de l’utilisateur connecté.
- `POST /api/attendance/:loginId/absence` — marquer une absence, administrateur uniquement.

Les horaires sont stockés en UTC et interprétés selon `BUSINESS_TIME_ZONE` (configuré ici sur `Africa/Douala`). Le retard commence après 08:00.

## Installation

```powershell
cd backend
npm install
Copy-Item .env.example .env
npm run db:migrate
npm run db:bootstrap-admin
npm run dev
```

Pour le développement local, installez PostgreSQL et créez une base vide nommée `media_graphics`. Dans `.env`, remplacez `CHANGE_ME` par le mot de passe du compte PostgreSQL local.

Appliquez le schéma initial depuis le dossier `backend` avec :

```powershell
npm run db:migrate
```

Le serveur écoute par défaut sur `http://localhost:3001`. Configurez dans `.env` `DATABASE_URL`, `SESSION_SECRET` (au moins 32 caractères) et `ADMIN_INITIAL_PASSWORD` (au moins 12 caractères) avant les commandes de migration et de création du compte administrateur.

## Vérification

Ouvrez `http://localhost:3001/api/health`. Le serveur indique `connected` si PostgreSQL est joignable. Le démarrage échoue explicitement si la base ou le secret de session n’est pas configuré.

La réponse doit être :

```json
{
  "status": "ok",
  "service": "media-graphics-backend",
  "database": "connected"
}
```

Lancez les tests unitaires avec `npm test`.
