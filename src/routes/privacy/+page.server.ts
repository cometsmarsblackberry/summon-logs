import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getConfig } from '#lib/server/config.js';
import { getPrivacyPages, privacyPageFor } from '#lib/server/privacy.js';

export const load: PageServerLoad = ({ locals }) => {
  // A temporary redirect, so browsers follow a later change of PRIVACY_URL.
  const { privacyUrl } = getConfig();
  if (privacyUrl) redirect(302, privacyUrl, { external: true });
  const pages = getPrivacyPages();
  if (!pages) error(404, 'Not found');
  return { policy: privacyPageFor(pages, locals.locale) };
};
