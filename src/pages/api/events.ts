import type { APIRoute } from 'astro';
import { audit, clientIp, json } from '../../lib/auth';
import { checkLimit, isTooFast, noteHit } from '../../lib/abuse.js';
import { notify } from '../../lib/notify.js';
import { createEvent, findDuplicate, listEvents, parseEvent, type EventInput } from '../../lib/events';

export const prerender = false;

/** Plafond partagé (Turso) : 20 propositions / heure / IP. */
const MAX_PER_HOUR = 20;
const HOUR = 60 * 60 * 1000;

export const GET: APIRoute = async () => {
  return json({ events: await listEvents({ status: 'approved' }) });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return json({ error: 'Requête invalide' }, 400);

  // Honeypot: bots fill hidden fields; answer success without inserting.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return json({ ok: true }, 201);
  }
  // Délai de remplissage mesuré côté serveur (cookie signé), pas par le client.
  if (isTooFast(cookies)) {
    return json({ error: 'Trop rapide : le formulaire vient d’être affiché.' }, 400);
  }

  const ip = clientIp(request);
  if (await checkLimit(`event:${ip}`, MAX_PER_HOUR)) {
    return json({ error: 'Trop de propositions. Réessayez plus tard.' }, 429);
  }

  // A player submission is always pending; the status is never client-supplied.
  delete body.status;
  try {
    const input = parseEvent(body) as EventInput;

    // Same animation already on file (pending or approved): do not create a twin.
    const duplicate = await findDuplicate(input);
    if (duplicate) {
      const pending = duplicate.status === 'pending';
      return json(
        {
          code: pending ? 'duplicate-pending' : 'already-exists',
          error: pending
            ? 'Cette animation est déjà proposée et attend la validation de l’organisation.'
            : 'Cette animation figure déjà dans l’agenda.',
        },
        409,
      );
    }

    const event = await createEvent(input, 'pending');
    await noteHit(`event:${ip}`, HOUR);
    await audit(`ip:${ip}`, 'event.propose', event.id, input.title);
    notify(`Nouvelle animation proposée : ${input.title} (${input.city}, ${input.startsOn}).`);
    return json({ ok: true }, 201);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Requête invalide' }, 400);
  }
};
