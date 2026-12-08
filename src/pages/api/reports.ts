import type { APIRoute } from 'astro';
import { audit, clientIp, isAdmin } from '../../lib/auth.js';
import { checkLimit, isTooFast, noteHit } from '../../lib/abuse.js';
import { notify } from '../../lib/notify.js';
import { createReport, listReports } from '../../lib/catalog-store.js';
import type { ReportRequest } from '../../lib/catalog-submit.js';
import type { Lang } from '../../i18n/index.js';

/** Plafond partagé (Turso) : 10 signalements / heure / IP. */
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 10;

export const GET: APIRoute = async ({ cookies, url }) => {
  if (!isAdmin(cookies)) return Response.json({ error: 'forbidden' }, { status: 403 });
  const status = url.searchParams.get('status') === 'closed' ? 'closed' : 'open';
  return Response.json(await listReports(status));
};

export const POST: APIRoute = async ({ request, cookies, locals }) => {
  const lang: Lang = (locals as { lang?: Lang }).lang ?? 'fr';
  let body: ReportRequest;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'bad request' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || !body.itemId) {
    return Response.json({ error: 'invalid item' }, { status: 400 });
  }
  if (body.website && body.website.trim() !== '') {
    return Response.json({ error: 'bot' }, { status: 400 });
  }
  if (isTooFast(cookies)) {
    return Response.json({ error: 'bot' }, { status: 400 });
  }

  const ip = clientIp(request);
  if (await checkLimit(`report:${ip}`, MAX_PER_WINDOW)) {
    return Response.json({ error: 'rate-limited' }, { status: 429 });
  }

  const result = await createReport(body, lang);
  if ('error' in result) {
    const status = result.error === 'bot' || result.error === 'invalid item' ? 400 : 409;
    return Response.json(result, { status });
  }
  await noteHit(`report:${ip}`, WINDOW_MS);
  await audit(`ip:${ip}`, 'report.create', result.id, body.itemId);
  notify(`Nouveau signalement catalogue : ${body.itemId} (${body.reason}).`);
  return Response.json({ ok: true, id: result.id });
};
