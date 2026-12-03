import type { PageServerLoad } from './$types';
import { getDb } from '#lib/server/db.js';
import { listLogs, listLogsByPlayer } from '#lib/server/logs.js';
import { isSteamId64 } from '#lib/utils/steamid.js';

export const load: PageServerLoad = ({ url }) => {
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const player = url.searchParams.get('player')?.trim() || null;
  const db = getDb();

  if (player && isSteamId64(player)) {
    const { logs, total, totalPages, playerName } = listLogsByPlayer(db, player, page);
    return {
      logs,
      pagination: { page, totalPages, total },
      filterPlayer: { steamId: player, name: playerName },
    };
  }

  const { logs, total, totalPages } = listLogs(db, page);
  return {
    logs,
    pagination: { page, totalPages, total },
    filterPlayer: null,
  };
};
