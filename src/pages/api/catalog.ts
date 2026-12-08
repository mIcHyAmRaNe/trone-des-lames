import { createHash } from 'node:crypto';
import type { APIRoute } from 'astro';
import { loadMergedCatalog } from '../../lib/catalog-store.js';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  try {
    const catalog = await loadMergedCatalog();
    const body = JSON.stringify(catalog);
    // Les overrides changent l'empreinte : le cache CDN suit les validations.
    const etag = `"${createHash('sha256').update(body).digest('base64url')}"`;
    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, {
        status: 304,
        headers: { etag, 'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' },
      });
    }
    return new Response(body, {
      headers: {
        'content-type': 'application/json',
        'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
        etag,
      },
    });
  } catch (e) {
    console.error('[api/catalog]', e);
    // Dégradé : servir le catalogue de base statique
    const base = await import('../../../public/rk/catalog.json', { with: { type: 'json' } });
    return new Response(JSON.stringify(base.default), {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        'x-catalog-degraded': 'true',
      },
    });
  }
};
