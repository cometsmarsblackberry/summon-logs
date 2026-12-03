import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE } from '#lib/i18n/index.js';
import { localRedirectPath } from '#lib/server/i18n.js';

/** The footer's language menu posts here; the choice is kept in a cookie for a year. */
export const POST: RequestHandler = async ({ request, cookies }) => {
  const form = await request.formData().catch(() => null);
  const lang = form?.get('lang');
  cookies.set(LOCALE_COOKIE, isLocale(lang) ? lang : DEFAULT_LOCALE, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  });
  redirect(303, localRedirectPath(form?.get('redirect')));
};
