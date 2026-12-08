// Limites partagées (Turso) : une Map en mémoire ne survit pas aux invocations
// Vercel et peut être vidée par un arrosage d'IP. Le cookie de formulaire est
// signé côté serveur : le délai de remplissage ne peut plus être inventé par le client.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { APIContext } from 'astro';
import { getDb } from './db.ts';
import { appSecret, isProd } from './secret.ts';

const FORM_COOKIE = 'tdl_form';
export const FORM_MIN_MS = 1200;
const FORM_MAX_MS = 24 * 60 * 60 * 1000;

function sign(value: string) {
  return createHmac('sha256', appSecret()).update(value).digest('hex');
}

function same(a: string, b: string) {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

/** Posé par le middleware sur les réponses HTML, jamais sur les routes API. */
export function issueFormCookie(cookies: APIContext['cookies']) {
  const t = String(Date.now());
  cookies.set(FORM_COOKIE, `${t}.${sign(t)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd(),
    path: '/',
    maxAge: Math.floor(FORM_MAX_MS / 1000),
  });
}

/** Âge du formulaire en ms, ou null si absent/falsifié/périmé. */
export function formAgeMs(cookies: APIContext['cookies']): number | null {
  const raw = cookies.get(FORM_COOKIE)?.value;
  if (!raw) return null;
  const [t, sig] = raw.split('.');
  if (!t || !sig || !same(sig, sign(t))) return null;
  const age = Date.now() - Number(t);
  return Number.isFinite(age) && age >= 0 && age <= FORM_MAX_MS ? age : null;
}

export function isTooFast(cookies: APIContext['cookies']): boolean {
  const age = formAgeMs(cookies);
  return age === null || age < FORM_MIN_MS;
}

type LimitRow = { n: number; reset: number };

export async function checkLimit(key: string, max: number): Promise<boolean> {
  const d = await getDb();
  const row = (await d.execute({ sql: 'SELECT n, reset FROM rate_limits WHERE key = ?', args: [key] }))
    .rows[0] as unknown as LimitRow | undefined;
  if (!row) return false;
  if (Date.now() > row.reset) {
    await d.execute({ sql: 'DELETE FROM rate_limits WHERE key = ?', args: [key] });
    return false;
  }
  return row.n >= max;
}

export async function noteHit(key: string, windowMs: number): Promise<void> {
  const d = await getDb();
  const now = Date.now();
  await d.execute({
    sql: `INSERT INTO rate_limits (key, n, reset) VALUES (?, 1, ?)
          ON CONFLICT(key) DO UPDATE SET
            n = CASE WHEN rate_limits.reset < ? THEN 1 ELSE rate_limits.n + 1 END,
            reset = CASE WHEN rate_limits.reset < ? THEN ? ELSE rate_limits.reset END`,
    args: [key, now + windowMs, now, now, now + windowMs],
  });
}

/** Anciennes limites en mémoire vidées périodiquement pour ne pas croître sans borne. */
export async function pruneLimits(): Promise<void> {
  const d = await getDb();
  await d.execute({ sql: 'DELETE FROM rate_limits WHERE reset < ?', args: [Date.now()] });
}
