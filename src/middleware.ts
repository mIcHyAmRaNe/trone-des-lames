import { defineMiddleware } from 'astro:middleware';
import { DEFAULT_LANG, LANG_COOKIE, isLang } from './i18n';
import { issueFormCookie, pruneLimits } from './lib/abuse.js';

/** Langue du visiteur : `?lang=` (lien partageable) puis cookie, sinon français. */
export const onRequest = defineMiddleware(async (context, next) => {
  const asked = context.url.searchParams.get('lang');
  const saved = context.cookies.get(LANG_COOKIE)?.value;
  const lang = isLang(asked) ? asked : isLang(saved) ? saved : DEFAULT_LANG;

  if (isLang(asked) && asked !== saved) {
    context.cookies.set(LANG_COOKIE, asked, {
      path: '/',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365,
      secure: context.url.protocol === 'https:',
    });
  }
  context.locals.lang = lang;

  const isDocument =
    context.request.method === 'GET' &&
    !context.url.pathname.startsWith('/api/') &&
    (context.request.headers.get('accept') ?? '').includes('text/html');

  if (isDocument) {
    // Le formulaire prouve son ancienneté via un cookie signé, pas un champ client.
    issueFormCookie(context.cookies);
    if (Math.random() < 0.01) void pruneLimits();
  }

  const response = await next();
  if (isDocument) {
    // La langue vient du cookie : un cache partagé doit en tenir compte.
    const vary = response.headers.get('vary');
    if (!vary?.toLowerCase().includes('cookie')) {
      response.headers.set('vary', vary ? `${vary}, Cookie` : 'Cookie');
    }
  }
  return response;
});
