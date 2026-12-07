import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createI18n } from '#lib/i18n/index.js';
import { getConfig } from '#lib/server/config.js';
import { getDb } from '#lib/server/db.js';
import { getStringOverrides, messagesFor } from '#lib/server/i18n.js';
import { getLog } from '#lib/server/logs.js';
import { PREVIEW_CLASS_ICONS } from '#lib/server/previewIcons.js';
import { cachedPreviewImage, renderPreviewImage } from '#lib/server/previewImage.js';

// The image's text is in English for every visitor; see previewImage.ts.
const english = createI18n(() => ({ locale: 'en', messages: messagesFor('en', getStringOverrides()) }));

/** The image that link previews of the log page show. */
export const GET: RequestHandler = async ({ params }) => {
  const log = getLog(getDb(), params.id);
  if (!log) error(404, 'Log not found');

  const image = await cachedPreviewImage(`${log.id} ${log.uploadedAt}`, () =>
    renderPreviewImage(log, {
      siteName: getConfig().siteName,
      classIcons: PREVIEW_CLASS_ICONS,
      i18n: english,
    }),
  );
  // A log without two sides to show has no image.
  if (!image) error(404, 'No preview image for this log');

  return new Response(image, {
    headers: {
      'Content-Type': 'image/png',
      // A day, so that a new look reaches images cached by a CDN.
      'Cache-Control': 'public, max-age=86400',
    },
  });
};
