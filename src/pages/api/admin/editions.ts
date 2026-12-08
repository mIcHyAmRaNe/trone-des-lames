import type { APIRoute } from 'astro';
import { getDb } from '../../../lib/db';
import { audit, isAdmin, json, unauthorized } from '../../../lib/auth';

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  if (!isAdmin(cookies)) return unauthorized();
  const d = await getDb();
  const r = await d.execute({ sql: 'SELECT slug, name FROM editions ORDER BY id', args: [] });
  return json({ editions: r.rows });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!isAdmin(cookies)) return unauthorized();

  const body = (await request.json().catch(() => null)) as { slug?: string; name?: string } | null;
  const slug = (body?.slug ?? '').trim().toLowerCase();
  const name = (body?.name ?? '').trim();
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return json({ error: 'Slug invalide (a-z, 0-9, -)' }, 400);
  if (name.length < 2 || name.length > 60) return json({ error: 'Nom invalide (2 à 60 caractères)' }, 400);

  const d = await getDb();
  try {
    await d.execute({
      sql: 'INSERT INTO editions (slug, name) VALUES (?, ?)',
      args: [slug, name],
    });
  } catch {
    return json({ error: 'Cette édition existe déjà' }, 409);
  }
  await audit(cookies, 'edition.create', slug, name);
  return json({ ok: true, slug }, 201);
};
