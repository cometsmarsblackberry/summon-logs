import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getConfig } from '#lib/server/config.js';
import { getDb } from '#lib/server/db.js';
import { getLog } from '#lib/server/logs.js';

/** A short public summary of one log, for sites that link to it. */
export const GET: RequestHandler = ({ params }) => {
  const id = params.id;
  const log = getLog(getDb(), id);
  if (!log) error(404, 'Log not found');

  return json(
    {
      id: log.id,
      kind: log.kind,
      url: `${getConfig().publicUrl}/${log.id}`,
      sourceId: log.mgeMatchId,
      hostname: log.hostname,
      map: log.map,
      arena: log.arena,
      gamemode: log.gamemode,
      format: log.format,
      aborted: log.aborted,
      startedAt: log.startedAt,
      endedAt: log.endedAt,
      durationSec: log.durationSec,
      uploadedAt: log.uploadedAt,
      players: log.parsedData.players.map((p) => ({
        steamId: p.steamId,
        name: p.name,
        team: p.team,
        class: p.startClass,
        score: p.score,
        won: p.won,
      })),
    },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
};
