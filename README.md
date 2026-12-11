# AppligestionPressence

L’application web utilise l’API MEDIA GRAPHICS hébergée sur Render pour l’authentification, les comptes du personnel et les présences. Les données ne sont plus enregistrées dans le stockage local du navigateur; une connexion Internet est nécessaire.

Pour autoriser l’application publiée à accéder à l’API, configurez `FRONTEND_URL` dans les variables Render avec l’URL exacte du site frontend (sans `/` final). L’administrateur se connecte avec les identifiants créés au déploiement du backend. Les membres peuvent créer leur compte depuis l’écran de connexion avec un identifiant et un mot de passe d’au moins 12 caractères; les comptes sont activés immédiatement.
