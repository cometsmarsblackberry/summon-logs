import type { LayoutServerLoad } from './$types';
import { getConfig } from '#lib/server/config.js';
import { getStringOverrides, messagesFor } from '#lib/server/i18n.js';
import { getPrivacyPages } from '#lib/server/privacy.js';

// This load does not read the URL, so it is not run again on every client-side
// navigation, and the strings are sent once per page load.
export const load: LayoutServerLoad = ({ locals }) => {
  const { siteName, homeUrl, discordUrl, sourceUrl, logoUrl, faviconUrl, ogImageUrl, publicUrl } = getConfig();
  return {
    siteName,
    homeUrl,
    discordUrl,
    sourceUrl,
    logoUrl,
    faviconUrl,
    ogImageUrl,
    publicUrl,
    hasPrivacyPage: getPrivacyPages() !== null,
    locale: locals.locale,
    messages: messagesFor(locals.locale, getStringOverrides()),
  };
};
