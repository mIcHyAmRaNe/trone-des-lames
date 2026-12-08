import type { APIRoute } from 'astro';
import { getDb } from '../../../lib/db';
import { isAdmin, json, unauthorized } from '../../../lib/auth';

export const prerender = false;

const MAX = 200;

export const GET: APIRoute = async ({ cookies, url }) => {
  if (!isAdmin(cookies)) return unauthorized();
  const limit = Math.min(MAX, Math.max(1, Number(url.searchParams.get('limit')) || 50));
  const d = await getDb();
  const r = await d.execute({
    sql: 'SELECT id, at, actor, action, target, detail FROM admin_audit ORDER BY id DESC LIMIT ?',
    args: [limit],
  });
  return json({ entries: r.rows });
};
