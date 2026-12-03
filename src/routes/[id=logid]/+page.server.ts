// Adapted from mge.tf (https://github.com/mgetf/website-next),
// src/routes/logs/[id]/+page.server.ts at commit a2561bf.
// Copyright (C) 2026 mge.tf contributors. Modified for summon-logs on 2026-11-27.
// Licensed under AGPL-3.0-or-later; see LICENSE.
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getDb } from '#lib/server/db.js';
import { getLog } from '#lib/server/logs.js';
import { steamId64FromSteamId3 } from '#lib/utils/steamid.js';

export const load: PageServerLoad = ({ params }) => {
  const id = params.id;
  const log = getLog(getDb(), id);
  if (!log) error(404, 'Log not found');

  const profileSteamIds: Record<string, string> = {};
  for (const player of log.parsedData.players) {
    const id64 = steamId64FromSteamId3(player.steamId);
    if (id64) profileSteamIds[player.steamId] = id64;
  }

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
  };
};
