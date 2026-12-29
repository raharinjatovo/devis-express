# Mettre en ligne derrière nginx

1. Copier le projet sur le serveur, par exemple dans `/opt/devis-express`.
2. Créer `.env` à partir de `.env.example` avec :
   - `DB_PASSWORD` : une longue valeur aléatoire, lettres et chiffres ;
   - `URL_PUBLIQUE=https://devis.exemple.fr` ;
   - `COOKIE_SECURISE=true`.
3. Lancer `docker compose up -d --build --wait`.
4. Ajouter un fichier nginx pour le sous-domaine :

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name devis.exemple.fr;
    client_max_body_size 128k;

    location / {
        proxy_pass http://127.0.0.1:8096;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

5. Vérifier avec `nginx -t`, recharger, puis obtenir le certificat : `certbot --nginx -d devis.exemple.fr`.

`X-Forwarded-For` est indispensable : sans lui, tous les visiteurs partagent la même limite de requêtes.

Pour mettre à jour : copier la nouvelle version, puis relancer l'étape 3. Les migrations s'appliquent au démarrage.
