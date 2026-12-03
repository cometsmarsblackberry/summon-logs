import { redirect } from '@sveltejs/kit';
import { getConfig } from '#lib/server/config.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
  const { faviconUrl } = getConfig();
  if (faviconUrl) redirect(302, faviconUrl, { external: true });
  return new Response(null, { status: 404 });
};
