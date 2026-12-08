import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { APIContext } from 'astro';
import { getDb } from './db.ts';
import { checkLimit, noteHit } from './abuse.ts';
import { adminPassword, adminUser, appSecret, isProd } from './secret.ts';

const COOKIE = 'tdl_admin';
const MAX_AGE = 60 * 60 * 12;
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW = 15 * 60 * 1000;

function sign(payload: string) {
  return createHmac('sha256', appSecret()).update(payload).digest('hex');
}

/** Comparaison à temps constant, longueur de la valeur attendue masquée. */
function sameSecret(a: string, b: string) {
  return timingSafeEqual(
    createHash('sha256').update(a).digest(),
    createHash('sha256').update(b).digest(),
  );
}

/** Le mot de passe change déconnecte tout le monde via son empreinte dans la signature. */
function fingerprint() {
  return createHash('sha256').update(adminPassword()).digest('hex').slice(0, 16);
}

export function issueCookie(c: APIContext['cookies']) {
  const exp = String(Date.now() + MAX_AGE * 1000);
  const user = adminUser();
  c.set(COOKIE, `${exp}.${user}.${sign(`${exp}.${user}.${fingerprint()}`)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd(),
    path: '/',
    maxAge: MAX_AGE,
  });
}

export function clearCookie(c: APIContext['cookies']) {
  c.delete(COOKIE, { path: '/' });
}

export function isAdmin(c: APIContext['cookies']): boolean {
  return adminIdentity(c) !== null;
}

/** Identité signée de l'opérateur, utilisée par le journal d'audit. */
export function adminIdentity(c: APIContext['cookies']): string | null {
  const raw = c.get(COOKIE)?.value;
  if (!raw) return null;
  const [exp, user, sig] = raw.split('.');
  if (!exp || !user || !sig) return null;
  if (Number(exp) < Date.now()) return null;
  return sameSecret(sig, sign(`${exp}.${user}.${fingerprint()}`)) ? user : null;
}

export function checkPassword(input: string) {
  return sameSecret(input, adminPassword());
}

/**
 * Sur Vercel les en-têtes sont réécrits ; ailleurs ils sont approximatifs et
 * peuvent être forgés. Le compteur reste partagé via Turso, pas par instance.
 */
export function clientIp(request: Request) {
  return (
    request.headers.get('x-real-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    'local'
  );
}

export async function loginBlocked(ip: string): Promise<boolean> {
  return checkLimit(`login:${ip}`, MAX_ATTEMPTS);
}

export async function noteLoginFailure(ip: string): Promise<void> {
  await noteHit(`login:${ip}`, ATTEMPT_WINDOW);
}

export async function noteLoginSuccess(ip: string): Promise<void> {
  const d = await getDb();
  await d.execute({ sql: 'DELETE FROM rate_limits WHERE key = ?', args: [`login:${ip}`] });
}

/** Journal d'audit : chaque action admin porte un acteur et une cible. */
export async function audit(
  c: APIContext['cookies'] | string,
  action: string,
  target?: string | number | null,
  detail?: string | null,
): Promise<void> {
  const actor = typeof c === 'string' ? c : adminIdentity(c) ?? 'anonymous';
  const d = await getDb();
  await d.execute({
    sql: 'INSERT INTO admin_audit (actor, action, target, detail) VALUES (?, ?, ?, ?)',
    args: [actor, action, target == null ? null : String(target), detail ?? null],
  });
}

export function unauthorized() {
  return new Response(JSON.stringify({ error: 'Non autorisé' }), {
    status: 401,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
