# Guide : apprendre TypeScript avec Devis Express

Lire les fichiers dans cet ordre. Chaque étape propose un essai ; annulez-le ensuite avec Git.

## 1. Un schéma, un type
Fichier : `packages/shared/src/schemas.ts`

`demandeSchema` vérifie les données à l'exécution. `z.infer<typeof demandeSchema>` en tire le type `Demande`. La règle n'est écrite qu'une fois.

**Essai :** ajoutez le champ `etage: z.number()` à la peinture, puis lancez `npm run typecheck`. TypeScript montre chaque endroit à compléter.

## 2. L'union discriminée
Fichier : `packages/shared/src/calcul.ts`

`Demande` est une peinture, un sol ou une salle d'eau. Dans `case 'sol'`, TypeScript sait que `revetement` existe et que `etatMurs` n'existe pas.

**Essai :** lisez `demande.etatMurs` dans le cas `sol`. L'erreur apparaît avant d'exécuter quoi que ce soit.

## 3. `unknown` plutôt que `any`
Fichier : `apps/web/src/api.ts`

`any` désactive les contrôles. `unknown` oblige à vérifier avant d'utiliser. La fonction `requete` reçoit `unknown`, le passe au schéma, puis rend un type sûr.

## 4. Les génériques
Même fichier : `requete<S extends z.ZodType>` renvoie `z.output<S>`. Le type de la réponse suit le schéma donné. `useRessource<T>` applique la même idée à un hook React.

## 5. Des états impossibles à mélanger
`Ressource<T>` vaut « chargement », « erreur » ou « prêt ». On ne peut pas lire `valeur` pendant le chargement.

## 6. Typer Express
Fichiers : `apps/api/src/app.ts` et `erreurs.ts`

`req.body` n'est pas fiable. `valider(schema, req.body)` le contrôle et donne son type à la suite du code. `Record<CodeErreur, number>` oblige à prévoir un statut HTTP pour chaque code.

## 7. Les réglages stricts
Fichier : `tsconfig.base.json`

- `strict` : pas de valeur absente oubliée.
- `noUncheckedIndexedAccess` : `rows[0]` peut être absent.
- `exactOptionalPropertyTypes` : « absent » et « undefined » sont distincts.

## Questions pour vérifier
1. Pourquoi le serveur valide-t-il des données déjà validées par le navigateur ?
2. Que se passe-t-il si l'on ajoute un statut sans compléter `LIBELLES_STATUT` ?
3. Pourquoi `unknown` est-il plus sûr que `any` ?
