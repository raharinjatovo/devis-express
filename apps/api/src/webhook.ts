import { createHmac } from 'node:crypto';
import type { DevisClient } from '@devis/shared';

export interface CibleWebhook { url: string; secret: string }
export interface MessageWebhook {
  evenement: 'devis.envoye' | 'devis.accepte' | 'devis.refuse'; emisLe?: string;
  devis?: Pick<DevisClient, 'numero' | 'version' | 'client' | 'expireLe'> & { ttcCentimes: number; lien: string };
}

export const signer = (corps: string, secret: string) => `sha256=${createHmac('sha256', secret).update(corps).digest('hex')}`;

/** Un échec est journalisé, jamais transmis à l'utilisateur. Renvoie true si la cible a bien reçu le message. */
export async function envoyerWebhook(cible: CibleWebhook, message: MessageWebhook, delaiMs = 5_000): Promise<boolean> {
  const corps = JSON.stringify(message);
  try {
    const reponse = await fetch(cible.url, {
      method: 'POST', body: corps, redirect: 'error', signal: AbortSignal.timeout(delaiMs),
      headers: { 'content-type': 'application/json', 'x-devis-signature': signer(corps, cible.secret) },
    });
    await reponse.body?.cancel();
    if (!reponse.ok) console.warn(`Webhook ${message.evenement} : réponse ${reponse.status}`);
    return reponse.ok;
  } catch (erreur) {
    console.warn(`Webhook ${message.evenement} : échec (${erreur instanceof Error ? erreur.name : 'inconnu'})`);
    return false;
  }
}
