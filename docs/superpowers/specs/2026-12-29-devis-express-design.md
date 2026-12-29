# Devis Express : fiche de conception

Date : 29 décembre 2026. Statut : validée le 29 décembre 2026.
Les points marqués **(choix proposé)** viennent du concepteur, pas d'une demande explicite.

## 1. Intention
Construire une application de démonstration que l'on peut montrer à un client potentiel. Elle prouve la maîtrise de TypeScript (carte Trello « Passer à TypeScript ») et donne envie de commander un outil semblable.

- **Public visé :** artisans et petites entreprises qui reçoivent des demandes de devis.
- **Entreprise fictive :** un artisan en peinture et rénovation, « Atelier Horizon » **(nom proposé)**.
- **Réussite :** un visiteur comprend l'intérêt et parcourt tout le cycle, de la demande à l'acceptation, en moins de deux minutes et sans créer de compte.

## 2. Objectifs et limites
**Objectifs**
- Prix en direct, tableau de bord, devis PDF, acceptation en ligne, webhook vers n8n.
- TypeScript strict de bout en bout, sans `any`, avec des types partagés entre l'écran et le serveur.
- Application dans Docker, en ligne en HTTPS sur `devis.mbolatiana.com`.

**Hors de la première version**
- Comptes utilisateurs, paiement, envoi réel d'e-mails ou de SMS, plusieurs entreprises, version anglaise, éditeur de tarifs, signature électronique qualifiée.

**À éviter absolument**
- Montrer à un visiteur ce qu'un autre a saisi.
- Afficher à l'écran un prix différent de celui du serveur ou du PDF.
- Gêner les autres sites du VPS.
- Laisser croire que l'entreprise, les prix ou les devis sont réels.

## 3. Approches étudiées

| Approche | Avantage | Inconvénient |
|---|---|---|
| **A. React + Express + PostgreSQL (retenue)** | Correspond à la carte : route Express typée, types partagés | Deux parties à assembler |
| B. Next.js seul | Moins de configuration | Pas d'Express, donc la carte n'est pas couverte |
| C. Convertir un ancien projet React | Suit la carte à la lettre | Résultat peu vendeur |

L'approche A a été présentée au commanditaire, qui l'a acceptée, avec le choix de Devis Express plutôt qu'un portail client ou une prise de rendez-vous.

## 4. Parcours

### Accueil
Une phrase sur le bénéfice et deux entrées : « Demander un devis » et « Voir le côté entreprise ». Un bandeau permanent indique : « Démonstration : entreprise et prix fictifs. »

### Prospect : demander un devis
Trois étapes sur une seule page : prestation, détails, coordonnées. Une demande porte sur une seule prestation **(choix proposé)** ; l'entreprise peut ajouter d'autres lignes ensuite. Le prix reste visible et change à chaque réglage.

```
+--------------------------------+---------------------+
| 1 Prestation                   | Votre estimation    |
| [Peinture] [Sol] [Salle d'eau] | Peinture 40 m²      |
| 2 Détails                      |            880,00 € |
| Surface  ----o----  40 m²      | Préparation 240,00 €|
| État des murs  [Moyen]         | TVA 10 %   112,00 € |
| 3 Coordonnées                  | Total TTC 1 232,00 €|
| Nom, e-mail                    | [Envoyer ma demande]|
+--------------------------------+---------------------+
```

Après l'envoi : page de confirmation et bouton « Voir ce que reçoit l'entreprise ». Les coordonnées sont préremplies avec un exemple fictif, et un texte invite à ne pas saisir de vraies données.

### Entreprise : traiter la demande
- Tableau de bord : montant accepté, devis en attente, taux d'acceptation, puis liste filtrable par statut. Taux = acceptés / (acceptés + refusés).
- « En attente » regroupe les statuts Envoyé et Vu.
- Fiche d'un devis : lignes modifiables (libellé, quantité, unité, prix unitaire, ajout et suppression) **(choix proposé)**, remise, durée de validité (30 jours par défaut), aperçu, PDF, bouton « Envoyer ».
- « Envoyer » n'envoie aucun e-mail : l'écran affiche le lien du client à ouvrir ou à copier.

### Client : répondre
Le lien ouvre le devis, sans connexion. Le client télécharge le PDF, puis accepte (nom et case à cocher) ou refuse (motif facultatif).

## 5. Statuts

| Statut | Passage |
|---|---|
| Nouveau | Demande reçue |
| Envoyé | L'entreprise envoie le devis |
| Vu | Le client ouvre le lien pour la première fois |
| Accepté / Refusé | Réponse du client, définitive |
| Expiré | Date de validité dépassée sans réponse, calculé à la lecture |

- Un devis envoyé n'est plus modifiable. « Corriger », possible pour un devis Envoyé, Vu ou Expiré, le repasse en Nouveau et augmente son numéro de version ; l'ancien lien affiche alors « devis en cours de révision » jusqu'au nouvel envoi.
- L'acceptation contient le numéro de version affiché. S'il a changé, elle est refusée et la page demande de recharger.
- L'aperçu côté entreprise ne compte pas comme une ouverture par le client.

## 6. Calcul du prix
Deux fonctions pures dans le paquet partagé, utilisées par l'écran et le serveur :
1. **Estimer** : transforme la demande du prospect en lignes, à partir des tarifs. Le serveur refait ce calcul et ignore tout prix envoyé par le prospect.
2. **Totaliser** : calcule remise, TVA et total à partir de lignes quelconques. L'entreprise peut fixer librement ses prix unitaires ; le serveur valide les lignes et recalcule toujours les totaux.

Montants en centimes entiers, arrondi au centime par ligne, puis sur la remise et la TVA. Un devis contient de 1 à 30 lignes, sans quantité ni prix négatif.

**Tarifs fictifs, hors taxes**

| Prestation | Base | Options |
|---|---|---|
| Peinture intérieure, 5 à 300 m² | 22 €/m² | Murs moyens +6 €/m², abîmés +14 €/m² ; plafond +18 €/m² de plafond |
| Pose de sol, 5 à 200 m² | Stratifié 28 €/m², parquet 52 €/m², carrelage 60 €/m² | Dépose de l'ancien sol +12 €/m² ; plinthes +9 €/m linéaire |
| Salle d'eau, 2 à 15 m² | Forfait 3 200 € + 420 €/m² | Douche à l'italienne +1 400 € ; meuble vasque +650 € |

- Minimum de facturation : 250 € HT, appliqué une seule fois par « Estimer », sous forme de ligne « Complément forfait minimum ». Cette ligne devient ensuite ordinaire : l'entreprise peut la modifier, et une remise peut faire passer le total sous 250 € **(choix proposé)**.
- TVA : 10 % pour un logement de plus de deux ans, 20 % sinon.
- Remise : en pourcentage entier de 0 à 30, avant TVA.
- Lignes, remise et taux sont copiés dans le devis : un changement de tarif ne modifie pas les anciens devis.

## 7. Démonstration publique
**(Choix proposé, remplace la remise à zéro nocturne annoncée.)** Chaque visiteur reçoit son propre espace isolé, avec huit devis d'exemple dans tous les statuts.

- Identifiant aléatoire dans un cookie `HttpOnly`, `Secure`, `SameSite=Lax`. Espace supprimé 24 heures après sa création.
- Toute requête de l'entreprise est limitée à l'espace du cookie. Le lien client utilise un jeton aléatoire de 128 bits au moins et fonctionne sur un autre appareil.
- Limites : 50 devis par espace, 2 000 espaces au total (au-delà, message « démonstration très demandée, réessayez plus tard »), nombre de requêtes limité par adresse IP.
- Pages exclues des moteurs de recherche, sauf l'accueil.
- L'adresse IP sert à la limitation, en mémoire seulement ; elle n'est pas enregistrée en base.

## 8. Architecture

```
Navigateur -> nginx (HTTPS) -> conteneur app -> conteneur PostgreSQL
                               Express + React    réseau privé
                                   |
                                   +-> webhook n8n (désactivé dans la démo)
```

- `packages/shared` : schémas Zod, types déduits, calcul du prix, statuts.
- `apps/api` : Express, règles métier, PostgreSQL, PDF avec PDFKit (sans navigateur intégré, pour économiser la mémoire).
- `apps/web` : React et Vite. Les réponses de l'API sont vérifiées avec les schémas partagés.
- Espaces de travail npm. Migrations SQL numérotées, appliquées au démarrage.
- Tables : `espaces`, `devis`, `lignes_devis`, `evenements`.

**Webhook :** si `WEBHOOK_URL` est défini, envoi de `devis.envoye`, `devis.accepte` et `devis.refuse`, signé en HMAC SHA-256. Délai de 5 secondes, sans nouvel essai ; un échec est journalisé et ne bloque pas l'utilisateur. Le dépôt contient un workflow n8n d'exemple qui vérifie la signature et prépare un message de relance, sans l'envoyer. Il est testé dans le n8n local du projet RAG, pas dans celui du VPS **(choix proposé)**.

**Erreurs :** format unique `{ code, message, champs? }`. Messages en français, sans détail technique. L'écran distingue chargement, liste vide, erreur et espace expiré.

## 9. Présentation
Sobre et professionnelle, utilisable au clavier et sur mobile dès 360 px. Contraste conforme à WCAG AA. L'identité visuelle précise est laissée au constructeur ; elle ne doit pas ressembler à un modèle générique.

## 10. Vérification
- **Calcul :** chaque prestation, option, minimum, TVA, remise et arrondi.
- **API avec un vrai PostgreSQL :** statuts, isolement entre espaces, version périmée, prix falsifié par un prospect, expiration.
- **Webhook :** signature valide et invalide, délai dépassé, puis un essai réel avec le workflow d'exemple.
- **Parcours complet dans un navigateur :** demande, envoi, acceptation, PDF ; bureau et mobile.
- **Qualité :** TypeScript `strict`, règle interdisant `any`, compilation, contrôles automatiques sur GitHub.

## 11. Mise en ligne
- Docker Compose dans `/opt/devis-express`. Port libre sur `127.0.0.1` uniquement (8096 envisagé). Base sans port public.
- Limites de mémoire : 256 Mo pour l'application, 256 Mo pour PostgreSQL. Consommation réelle mesurée après installation.
- Secrets dans un `.env` créé sur le serveur, jamais dans Git.
- Nouveau fichier nginx dédié et certificat Certbot. `nginx -t` avant rechargement. Aucun autre site n'est modifié.
- Contrôle des autres sites avant et après l'installation.
- Pas de sauvegarde : les données sont fictives et temporaires.
- **À faire par le commanditaire :** créer l'entrée DNS de type A pour `devis`.
- **Accord séparé :** publication du dépôt GitHub, puis ajout au ticket, au CV et au portfolio.

## 12. Laissé au constructeur
Noms internes, découpage des composants, bibliothèque de routage, textes d'exemple et style visuel, dans le respect des règles ci-dessus.
