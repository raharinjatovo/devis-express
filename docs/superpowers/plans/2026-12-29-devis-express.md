# Devis Express : plan de construction

> **Pour l'exécutant :** suivre avec superpowers:executing-plans, tâche par tâche. Méthode retenue : exécution dans la session, puis une relecture indépendante de l'ensemble.

**But :** une démonstration de devis en ligne, de la demande à l'acceptation, déployée sur `devis.mbolatiana.com`.

**Architecture :** monorepo npm. `packages/shared` contient les schémas Zod et le calcul ; `apps/api` (Express) sert l'API et l'interface compilée ; `apps/web` (React, Vite) consomme les mêmes schémas. Un conteneur applicatif et un conteneur PostgreSQL.

**Technique :** Node 24, TypeScript strict, Express 5, React, Vite, Zod, pg, PDFKit, Vitest, Playwright, Docker Compose.

**Fiche :** `docs/superpowers/specs/2026-12-29-devis-express-design.md`

## Contraintes globales
- Aucun `any`, `strict` et `noUncheckedIndexedAccess` actifs.
- Montants en centimes entiers ; quantités à deux décimales au plus.
- Textes en français. Messages d'erreur `{ code, message, champs? }`.
- Aucune donnée réelle, aucun secret, aucune adresse IP de serveur dans le dépôt.
- 256 Mo par conteneur. Port public sur `127.0.0.1` uniquement.

## Points de vigilance
1. Double clic sur « Accepter » : une seule acceptation, la seconde requête reçoit `409 DEJA_REPONDU`. (Tâche 2)
2. Page client ouverte pendant une correction : acceptation refusée avec `409 VERSION_PERIMEE`. (Tâche 2)
3. Champ numérique vidé ou décimal à virgule dans l'éditeur : message clair, jamais `NaN`. (Tâche 3)
4. Libellé très long ou 30 lignes : le PDF passe à la page suivante sans couper les totaux. (Tâche 4)
5. Onglet resté ouvert plus de 24 h : écran « espace expiré » avec un bouton pour recommencer. (Tâches 2 et 3)

## Tâche 1 : calcul et types partagés
**Fichiers :** `packages/shared/src/{schemas,tarifs,calcul,statuts,index}.ts`, `packages/shared/test/calcul.test.ts`, configuration racine.

**Produit :**
- `demandeSchema` : union sur `prestation` (`peinture`, `sol`, `salle_deau`), plus `logementPlusDeDeuxAns: boolean`
- `Ligne = { libelle: string; quantite: number; unite: 'm²'|'ml'|'forfait'|'u'|'h'; prixUnitaireCentimes: number }`
- `estimer(demande: Demande): { lignes: Ligne[]; tva: 10 | 20 }`
- `totalLigne(ligne: Ligne): number`
- `totaliser(lignes: Ligne[], remise: number, tva: number): Totaux`, avec `Totaux = { brutCentimes; remiseCentimes; htCentimes; tvaCentimes; ttcCentimes }`
- `statutEffectif(statut, expireLe, maintenant): StatutAffiche`

- [ ] Tests d'abord, avec ces valeurs :
  - peinture 40 m², murs moyens, 10 % : lignes 88 000 et 24 000, TVA 11 200, TTC 123 200
  - peinture 5 m², murs en bon état : complément 14 000, HT 25 000
  - peinture 12 m² (26 400) : pas de complément
  - sol 20 m² parquet, dépose, 18 ml : 104 000 + 24 000 + 16 200
  - salle d'eau 4 m², douche et meuble : 320 000 + 168 000 + 140 000 + 65 000
  - logement récent : TVA 20 ; remise 15 % calculée avant TVA ; arrondi de 1,25 × 333 = 416
  - surface 4 ou 301, remise 31, quantité négative : refusées
- [ ] Vérifier l'échec, écrire le code, vérifier le succès, enregistrer.

## Tâche 2 : API et base
**Fichiers :** `apps/api/migrations/001-initial.sql`, `apps/api/src/{config,db,app,index,erreurs,espaces,devis,exemples,webhook}.ts`, `apps/api/test/api.test.ts`.

**Produit :** `creerApp(deps: { pool; config; maintenant?: () => Date }): Express`

| Route | Effet |
|---|---|
| `GET /api/sante` | État de l'application et de la base |
| `POST /api/espaces` | Crée l'espace, huit exemples et le cookie |
| `POST /api/demandes` | Crée un devis Nouveau, prix recalculé |
| `GET /api/devis` | Liste et indicateurs de l'espace |
| `GET`, `PUT /api/devis/:id` | Lire, modifier un devis Nouveau |
| `POST /api/devis/:id/envoyer`, `/corriger` | Changer de statut |
| `GET /api/devis/:id/pdf`, `GET /api/client/:jeton/pdf` | PDF |
| `GET /api/client/:jeton` | Lire, ou `{ enRevision: true }` |
| `POST /api/client/:jeton/ouverture`, `/accepter`, `/refuser` | Marquer vu, répondre |

Codes : `ESPACE_ABSENT` 401, `ESPACE_EXPIRE` 410, `INTROUVABLE` 404, `STATUT_INVALIDE`, `VERSION_PERIMEE`, `DEJA_REPONDU`, `DEVIS_EXPIRE` 409, `VALIDATION` 422, `LIMITE_DEVIS`, `TROP_DE_REQUETES` 429, `DEMO_COMPLETE` 503.

- [ ] Tests sur un vrai PostgreSQL : cycle complet, isolement entre deux espaces (404), prix falsifié ignoré, version périmée, double acceptation simultanée, expiration, correction puis renvoi avec le même lien, 51e devis, espace expiré, purge.
- [ ] Vérifier l'échec, écrire le code, vérifier le succès, enregistrer.

## Tâche 3 : interface
**Fichiers :** `apps/web/src/{main,App,api,format}.tsx`, `pages/*`, `composants/*`, `styles.css`, `apps/web/test/format.test.ts`.

Routes : `/`, `/demande`, `/demande/envoyee/:id`, `/entreprise`, `/entreprise/devis/:id`, `/d/:jeton`.

- [ ] Test de `lireNombre(texte: string): number | null` : `"12,5"` donne 12.5 ; `""`, `"abc"` et `"1,234"` donnent `null`.
- [ ] Pages, états de chargement, vide, erreur et expiré ; clavier ; 360 px ; contraste AA.
- [ ] Contrôle visuel sur bureau et mobile, puis enregistrement.

## Tâche 4 : PDF, webhook et workflow n8n
**Fichiers :** `apps/api/src/pdf.ts`, `apps/api/src/webhook.ts`, leurs tests, `n8n/relance-devis.json`, `n8n/README.md`.

- `genererPdf(devis: DevisDetail): Promise<Buffer>`
- `signer(corps: string, secret: string): string`, soit `sha256=` suivi du HMAC en hexadécimal, dans l'en-tête `X-Devis-Signature`. Le corps contient `emisLe`.

- [ ] Tests : PDF valide et montants identiques à `totaliser`, 30 lignes longues sur plusieurs pages, signature vérifiable, délai de 5 s dépassé sans bloquer.
- [ ] Workflow importé dans le n8n local du projet RAG : bonne signature acceptée, mauvaise refusée.

## Tâche 5 : Docker et parcours complet
**Fichiers :** `Dockerfile`, `compose.yml`, `.env.example`, `e2e/parcours.spec.ts`, `.github/workflows/verifier.yml`, `README.md`.

- [ ] Image avec utilisateur non root, contrôle de santé, limites de 256 Mo.
- [ ] Playwright contre les conteneurs, bureau et mobile : demande, envoi, ouverture, acceptation, PDF.
- [ ] Mesure de la mémoire. Relecture indépendante, corrections.

## Tâche 6 : mise en ligne
- [ ] Relever l'état des autres sites, vérifier le DNS et le port 8096.
- [ ] Copier le code dans `/opt/devis-express`, créer `.env` sur le serveur, démarrer.
- [ ] Ajouter le fichier nginx, `nginx -t`, recharger, obtenir le certificat.
- [ ] Rejouer le parcours en ligne, contrôler de nouveau les autres sites, mesurer la mémoire.
- [ ] Mettre à jour `PROGRESSION.md` et `CLAUDE.md`.
