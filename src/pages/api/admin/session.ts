import type { APIRoute } from 'astro';
import {
  audit,
  checkPassword,
  clearCookie,
  clientIp,
  isAdmin,
  issueCookie,
  json,
  loginBlocked,
  noteLoginFailure,
  noteLoginSuccess,
  unauthorized,
} from '../../../lib/auth';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  const ip = clientIp(request);
  if (await loginBlocked(ip)) {
    return json({ error: 'Trop de tentatives. Réessayez dans quelques minutes.' }, 429);
  }

  let body: { password?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Requête invalide' }, 400);
  }
  if (!body.password || !checkPassword(body.password)) {
    await noteLoginFailure(ip);
    await audit(`ip:${ip}`, 'admin.login.failed', 'session', ip);
    return json({ error: 'Mot de passe incorrect' }, 401);
  }
  await noteLoginSuccess(ip);
  issueCookie(cookies);
  await audit(cookies, 'admin.login', 'session', ip);
  return json({ ok: true });
};

export const DELETE: APIRoute = async ({ cookies }) => {
  await audit(cookies, 'admin.logout', 'session');
  clearCookie(cookies);
  return json({ ok: true });
};

export const GET: APIRoute = async ({ cookies }) => {
  return isAdmin(cookies) ? json({ ok: true }) : unauthorized();
};
