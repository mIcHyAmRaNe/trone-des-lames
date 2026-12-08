import type { APIRoute } from 'astro';
import { getDb, getEdition, type Fighter, type Match } from '../../../lib/db';
import { audit, isAdmin, json, unauthorized } from '../../../lib/auth';
import { computeStandings } from '../../../lib/tournament';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, url }) => {
  if (!isAdmin(cookies)) return unauthorized();

  const body = (await request.json().catch(() => null)) as { what?: string; target?: string } | null;
  const what = body?.what ?? body?.target;
  if (what !== 'results' && what !== 'all') {
    return json({ error: 'Paramètre invalide' }, 400);
  }

  const edition = await getEdition(url.searchParams.get('slug') ?? undefined);
  const d = await getDb();

  if (what === 'all') {
    await d.batch(
      [
        { sql: 'DELETE FROM matches WHERE edition_id = ?', args: [edition.id] },
        { sql: 'DELETE FROM fighters WHERE edition_id = ?', args: [edition.id] },
      ],
      'write',
    );
    return json({ ok: true });
  }

  // Results only: keep fighters and the drawn groups, rebuild the bracket from
  // the (now empty) group standings so the page never shows orphaned nodes.
  await d.batch(
    [
      {
        sql: `UPDATE matches SET winner_id = NULL, a_score = NULL, b_score = NULL,
              forfeit = 0, played = 0
              WHERE edition_id = ?`,
        args: [edition.id],
      },
      { sql: "DELETE FROM matches WHERE edition_id = ? AND phase <> 'group'", args: [edition.id] },
    ],
    'write',
  );

  const fr = await d.execute({
    sql: 'SELECT * FROM fighters WHERE edition_id = ?',
    args: [edition.id],
  });
  const fighters = fr.rows as unknown as Fighter[];

  // Sanity: standings must still be computable after the reset.
  const mr = await d.execute({
    sql: 'SELECT * FROM matches WHERE edition_id = ?',
    args: [edition.id],
  });
  computeStandings(fighters, mr.rows as unknown as Match[]);

  await audit(cookies, 'tournament.reset', edition.slug, what);
  return json({ ok: true });
};
