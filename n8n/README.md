# Relier Devis Express à n8n

Le workflow `relance-devis.json` reçoit les événements, vérifie leur signature et **prépare** un message. Il n'envoie rien.

| Événement | Message préparé |
|---|---|
| `devis.envoye` | Relance du client, trois jours plus tard |
| `devis.accepte` | Remerciement |
| `devis.refuse` | Note interne |

## Installer
1. Importer `relance-devis.json` dans n8n.
2. Créer un identifiant de type « Crypto » et remplir « Hmac Secret » avec le secret choisi.
3. Le sélectionner dans le nœud « Calculer la signature », puis publier le workflow.
4. Dans `.env` : `WEBHOOK_URL` = l'adresse de production du webhook, `WEBHOOK_SECRET` = le même secret. Relancer `docker compose up -d`.

Pour envoyer vraiment, ajouter un nœud d'e-mail à la suite.

## Sécurité
L'en-tête `X-Devis-Signature` contient `sha256=` puis le HMAC du corps. Une signature fausse, ou un message de plus de cinq minutes, reçoit une réponse 401.

Testé avec n8n 3.6.8. Une notification en échec n'est pas renvoyée.
