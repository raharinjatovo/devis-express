# Devis Express

Le devis en ligne pour les artisans : le prospect obtient son prix, l'entreprise ajuste et envoie, le client accepte.

**Essayer en ligne : https://devis.mbolatiana.com**

Projet de démonstration en **TypeScript strict, sans `any`**, du formulaire à la base de données. L'entreprise « Atelier Horizon », les personnes et les prix sont fictifs.

![Page d'accueil](docs/captures/accueil.png)

## Ce que fait l'application

| Qui | Quoi |
|---|---|
| Prospect | Choisit une prestation, voit le prix changer, envoie sa demande |
| Entreprise | Modifie les lignes, accorde une remise, envoie un lien, suit les réponses |
| Client | Lit le devis sans compte, télécharge le PDF, accepte ou refuse |

Chaque visiteur reçoit un espace privé avec huit exemples, effacé après 24 heures. Aucun e-mail n'est envoyé.

![Tableau de bord](docs/captures/tableau.png)

## Démarrer

Il faut Docker.

1. Copier `.env.example` en `.env` et choisir `DB_PASSWORD` (lettres et chiffres).
2. Lancer `docker compose up -d --build --wait`.
3. Ouvrir http://localhost:8096.

## Organisation

| Dossier | Contenu |
|---|---|
| `packages/shared` | Schémas Zod, tarifs et calcul, utilisés par l'API et l'interface |
| `apps/api` | Express, PostgreSQL, PDF, webhook |
| `apps/web` | React et Vite |
| `n8n` | Exemple de workflow relié au webhook |
| `e2e` | Parcours complet dans un navigateur |

Trois choix à retenir :
- Les types viennent des schémas : une réponse d'API mal formée est détectée à l'exécution, pas seulement à la compilation.
- Le serveur recalcule toujours le prix. Celui du navigateur n'est qu'un affichage.
- Les montants sont des centimes entiers, pour éviter les erreurs d'arrondi.

Pour comprendre le code pas à pas : [guide d'apprentissage](docs/GUIDE-TYPESCRIPT.md).

Pour une mise en ligne : [guide de déploiement](docs/DEPLOIEMENT.md).

## Vérifier

Il faut Node 24 et un PostgreSQL de test :

```
docker run -d --name devis-test-db -e POSTGRES_PASSWORD=test -e POSTGRES_DB=devis_test -p 127.0.0.1:5544:5432 postgres:17-alpine
npm ci
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run e2e
```

`npm run e2e` vise l'application lancée avec Docker sur le port 8096. Chaque passage crée une dizaine d'espaces, pour une limite de 60 par jour et par adresse : redémarrer l'application remet ce compteur à zéro.

## Limites

L'acceptation en ligne n'est pas une signature électronique qualifiée. L'application n'a ni comptes, ni paiement, ni envoi d'e-mails : c'est une démonstration, pas un logiciel de facturation.

## Licence

MIT
