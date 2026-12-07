// Adapted from mge.tf (https://github.com/mgetf/website-next),
// src/routes/logs/[id]/+page.server.ts at commit a2561bf.
// Copyright (C) 2026 mge.tf contributors. Modified for summon-logs on 2026-11-27.
// Modified on 2026-12-08: returns the text and image for link previews.
// Licensed under AGPL-3.0-or-later; see LICENSE.
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getConfig } from '#lib/server/config.js';
import { getDb } from '#lib/server/db.js';
import { getLog } from '#lib/server/logs.js';
import { getStringOverrides, messagesFor } from '#lib/server/i18n.js';
import { PREVIEW_IMAGE_HEIGHT, PREVIEW_IMAGE_WIDTH } from '#lib/server/previewImage.js';
import { createI18n } from '#lib/i18n/index.js';
import { logLinkPreview } from '#lib/utils/linkPreview.js';
import { steamId64FromSteamId3 } from '#lib/utils/steamid.js';

export const load: PageServerLoad = ({ params, locals }) => {
  const id = params.id;
  const log = getLog(getDb(), id);
  if (!log) error(404, 'Log not found');

  const profileSteamIds: Record<string, string> = {};
  for (const player of log.parsedData.players) {
    const id64 = steamId64FromSteamId3(player.steamId);
    if (id64) profileSteamIds[player.steamId] = id64;
  }

  const { locale } = locals;
  const i18n = createI18n(() => ({ locale, messages: messagesFor(locale, getStringOverrides()) }));
  const preview = logLinkPreview(log, i18n);

  return {
    log: {
      id: log.id,
      hostname: log.hostname,
      map: log.map,
      arena: log.arena,
      gamemode: log.gamemode,
      format: log.format,
      aborted: log.aborted,
      durationSec: log.durationSec,
      startedAt: log.startedAt,
      endedAt: log.endedAt,
      uploadedAt: log.uploadedAt,
      rawLogUrl: `/${log.id}/raw`,
      parsedData: log.parsedData,
    },
    profileSteamIds,
    previewTitle: preview.title,
    // The root layout uses these for the page's description and link preview.
    description: preview.description,
    // The image shows the same two sides as the title, so a log has one when it has a title.
    image: preview.title
      ? {
          url: `${getConfig().publicUrl}/${log.id}/preview.png`,
          width: PREVIEW_IMAGE_WIDTH,
          height: PREVIEW_IMAGE_HEIGHT,
          alt: preview.title,
        }
      : undefined,
  };
};
