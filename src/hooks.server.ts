import type { Handle } from '@sveltejs/kit/hooks';
import { getConfig } from '#lib/server/config.js';
import { getDb } from '#lib/server/db.js';
import { getStringOverrides } from '#lib/server/i18n.js';
import { getPrivacyPages } from '#lib/server/privacy.js';
import { getTheme, themeStylesheetTag } from '#lib/server/theme.js';
import { LOCALE_COOKIE, negotiateLocale } from '#lib/i18n/index.js';

// Fail at startup, not on the first request, when the configuration is wrong.
getConfig();
getDb();
getPrivacyPages();
getStringOverrides();
getTheme();

// The site title's web font. A theme brings its own fonts, so with a theme
// the site loads nothing from Bunny Fonts.
const SITE_FONT = `<link rel="preconnect" href="https://fonts.bunny.net" crossorigin />
    <link
      rel="preload"
      href="https://fonts.bunny.net/css?family=Inter:600&amp;display=swap"
      as="style"
      onload="this.onload=null;this.rel='stylesheet'"
    />
    <noscript>
      <link rel="stylesheet" href="https://fonts.bunny.net/css?family=Inter:600&amp;display=swap" />
    </noscript>`;

export const handle: Handle = async ({ event, resolve }) => {
  const locale = negotiateLocale(
    event.cookies.get(LOCALE_COOKIE),
    event.request.headers.get('accept-language'),
  );
  event.locals.locale = locale;

  const theme = getTheme();
  const response = await resolve(event, {
    transformPageChunk: ({ html }) =>
      html
        .replace('%lang%', locale)
        .replace('%font%', theme ? '' : SITE_FONT)
        .replace('%theme%', theme ? themeStylesheetTag(theme) : ''),
  });
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('X-Frame-Options', 'DENY');
  // Pages and their data are in the language picked from these request headers.
  if (event.isDataRequest || response.headers.get('content-type')?.startsWith('text/html')) {
    response.headers.append('Vary', 'Accept-Language, Cookie');
  }
  return response;
};
