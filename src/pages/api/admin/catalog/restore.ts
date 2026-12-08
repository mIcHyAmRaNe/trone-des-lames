import type { APIRoute } from 'astro';
import { audit, isAdmin, json, unauthorized } from '../../../../lib/auth';
import { restoreOverride } from '../../../../lib/catalog-store';
import type { Sexe } from '../../../../lib/wardrobe';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!isAdmin(cookies)) return unauthorized();

  const body = (await request.json().catch(() => null)) as
    | { itemId?: string; sexes?: string[] }
    | null;
  const itemId = (body?.itemId ?? '').trim();
  const sexes = (body?.sexes ?? []).filter((s): s is Sexe => s === 'M' || s === 'F');
  if (!itemId || sexes.length === 0) return json({ error: 'Objet ou sexes manquants' }, 400);

  const removed = await restoreOverride(itemId, sexes);
  if (removed === 0) return json({ error: 'Aucune modification approuvée pour cet objet' }, 404);

  await audit(cookies, 'catalog.restore', itemId, sexes.join(','));
  return json({ ok: true, removed });
};
