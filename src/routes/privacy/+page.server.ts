import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPrivacyPages, privacyPageFor } from '#lib/server/privacy.js';

export const load: PageServerLoad = ({ locals }) => {
  const pages = getPrivacyPages();
  if (!pages) error(404, 'Not found');
  return { policy: privacyPageFor(pages, locals.locale) };
};
