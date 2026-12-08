import type { APIRoute } from 'astro';
import { clientIp, json } from '../../../lib/auth';
import { checkLimit } from '../../../lib/abuse.js';
import { rkFiche } from '../../../lib/rk';
import {
  cacheFiche,
  cachedFiche,
  clearRkSession,
  openRkSession,
  setRkSession,
} from '../../../lib/rk-session';

const LOGIN_RE = /^[\p{L}\p{N} ._-]+$/u;
const CONFIG_ERROR = "La garde-robe n'est pas configurée (RK_USERNAME / RK_PASS).";
/** Chaque appel manqué sollicite le jeu avec le compte de service : plafond partagé. */
const MAX_PER_HOUR = 60;

export const GET: APIRoute = async ({ cookies, url, request }) => {
  const login = (url.searchParams.get('login') ?? '').trim();
  if (!login || login.length > 50 || !LOGIN_RE.test(login)) {
    return json({ error: 'Identifiant invalide' }, 400);
  }

  // La fiche d'un personnage est publique et identique pour tous : le cache
  // peut ignorer la session qui la demande.
  const hit = cachedFiche(login);
  if (hit) return json(hit);

  if (await checkLimit(`fiche:${clientIp(request)}`, MAX_PER_HOUR)) {
    return json({ error: 'Trop de consultations. Réessayez plus tard.' }, 429);
  }

  let session;
  try {
    session = await openRkSession(cookies);
  } catch {
    return json({ error: CONFIG_ERROR }, 502);
  }

  let out;
  try {
    out = await rkFiche(session.gameCookie, login);
  } catch {
    return json({ error: 'Le jeu est injoignable' }, 502);
  }

  if (out.kind === 'expired') {
    // Un seul nouvel essai, avec une session de jeu fraîche.
    clearRkSession(cookies);
    try {
      session = await openRkSession(cookies, true);
    } catch {
      return json({ error: CONFIG_ERROR }, 502);
    }
    try {
      out = await rkFiche(session.gameCookie, login);
    } catch {
      return json({ error: 'Le jeu est injoignable' }, 502);
    }
    if (out.kind === 'expired') {
      clearRkSession(cookies);
      return json({ expired: true }, 440);
    }
  }

  if (out.kind === 'notFound') {
    return json({ notFound: true }, 404);
  }

  cacheFiche(login, out.avatar);
  // Expiration glissante : chaque consultation repousse la session d'une heure.
  setRkSession(cookies, session);
  return json(out.avatar);
};
