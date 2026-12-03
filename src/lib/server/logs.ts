// Adapted from mge.tf (https://github.com/mgetf/website-next),
// src/lib/server/services/matchLogs.ts at commit a2561bf.
// Copyright (C) 2026 mge.tf contributors. Modified for summon-logs on 2026-11-27:
// stores logs in SQLite instead of PostgreSQL and R2, parses in-process,
// removes player addresses and chat, and remembers rejected uploads.
// Licensed under AGPL-3.0-or-later; see LICENSE.
import type { Database } from 'bun:sqlite';
import { gunzipSync, gzipSync } from 'node:zlib';
import { steamId3FromSteamId64 } from '#lib/utils/steamid.js';
import type {
  MatchLogSummary,
  MatchPreview,
  MatchPreviewSide,
  ParsedMatch,
  PlayerRecord,
} from '#lib/types/matchLog.js';
import { MGE_PARSER, ParseError, parseMgeLog } from './parsers/index.js';
import { redactLog } from './redact.js';

export const LOGS_PER_PAGE = 50;
export const MAX_LOG_BYTES = 600 * 1024;
const MAX_HOSTNAME_LENGTH = 128;
const SOURCE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export type LogKind = 'mge';

interface LogRow {
  id: number;
  kind: LogKind;
  source_id: string;
  hostname: string | null;
  map: string;
  arena: string | null;
  gamemode: string;
  format: string;
  aborted: number;
  players: string;
  preview: string | null;
  duration_sec: number | null;
  started_at: string | null;
  ended_at: string | null;
  uploaded_at: string;
}

export interface LogDetail extends MatchLogSummary {
  kind: LogKind;
  parsedData: ParsedMatch;
}

const SUMMARY_COLUMNS = `id, kind, source_id, hostname, map, arena, gamemode, format, aborted,
  players, preview, duration_sec, started_at, ended_at, uploaded_at`;

function sideFromPlayers(group: PlayerRecord[]): MatchPreviewSide | null {
  if (group.length === 0) return null;
  return {
    names: group.map((p) => p.name),
    classes: group.map((p) => p.startClass),
    score: Math.max(...group.map((p) => p.score)),
    team: group[0]!.team,
  };
}

export function buildPreview(parsed: ParsedMatch): MatchPreview | null {
  if (parsed.meta.aborted) {
    const red = sideFromPlayers(parsed.players.filter((p) => p.team === 'Red'));
    const blu = sideFromPlayers(parsed.players.filter((p) => p.team === 'Blue'));
    if (!red || !blu) return null;
    return { winner: red, loser: blu };
  }

  const winners = parsed.players.filter((p) => p.won);
  const losers = parsed.players.filter((p) => !p.won);
  const winner = sideFromPlayers(winners);
  const loser = sideFromPlayers(losers);
  if (!winner || !loser) return null;

  return { winner, loser };
}

function toSummary(row: LogRow): MatchLogSummary {
  const players: unknown = JSON.parse(row.players);
  return {
    id: row.id,
    mgeMatchId: row.source_id,
    hostname: row.hostname,
    map: row.map,
    arena: row.arena,
    gamemode: row.gamemode,
    format: row.format,
    aborted: row.aborted !== 0,
    players: Array.isArray(players) ? (players as string[]) : [],
    durationSec: row.duration_sec,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    uploadedAt: row.uploaded_at,
    preview: row.preview ? (JSON.parse(row.preview) as MatchPreview) : null,
  };
}

function cleanHostname(hostname: string | undefined): string | null {
  if (!hostname) return null;
  // Drop control characters; the hostname is shown on the log page.
  const cleaned = hostname.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return cleaned ? cleaned.slice(0, MAX_HOSTNAME_LENGTH) : null;
}

export function isValidSourceId(sourceId: string): boolean {
  return SOURCE_ID_RE.test(sourceId);
}

function findLogId(db: Database, kind: LogKind, sourceId: string): number | null {
  const row = db
    .query('SELECT id FROM logs WHERE kind = ? AND source_id = ?')
    .get(kind, sourceId) as { id: number } | null;
  return row?.id ?? null;
}

function recordRejection(db: Database, kind: LogKind, sourceId: string, error: string): void {
  const now = new Date().toISOString();
  db.query(
    `INSERT INTO rejected_uploads (kind, source_id, parser_version, error, first_seen_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (kind, source_id) DO UPDATE SET
       parser_version = excluded.parser_version,
       error = excluded.error,
       attempts = attempts + 1,
       last_seen_at = excluded.last_seen_at`,
  ).run(kind, sourceId, MGE_PARSER.version, error, now, now);
}

/**
 * Stores an mge_logs match log and returns its ID. Uploading the same match
 * again returns the stored log. Throws ParseError when the log is rejected.
 */
export function uploadMgeLog(
  db: Database,
  {
    sourceId,
    logText,
    hostname,
    uploader,
  }: { sourceId: string; logText: string; hostname?: string; uploader: string },
): { id: number; created: boolean } {
  const kind: LogKind = 'mge';
  if (!isValidSourceId(sourceId)) throw new ParseError('invalid matchid');

  const existing = findLogId(db, kind, sourceId);
  if (existing !== null) return { id: existing, created: false };

  const rejected = db
    .query('SELECT error FROM rejected_uploads WHERE kind = ? AND source_id = ? AND parser_version = ?')
    .get(kind, sourceId, MGE_PARSER.version) as { error: string } | null;
  if (rejected) {
    recordRejection(db, kind, sourceId, rejected.error);
    throw new ParseError(rejected.error);
  }

  const storedText = redactLog(logText);
  let parsed: ParsedMatch;
  try {
    parsed = parseMgeLog(storedText);
  } catch (err) {
    if (err instanceof ParseError) recordRejection(db, kind, sourceId, err.message);
    throw err;
  }

  const preview = buildPreview(parsed);
  const insert = db.transaction((): number => {
    const row = db
      .query(
        `INSERT INTO logs (kind, source_id, uploader, hostname, map, arena, gamemode, format,
           aborted, players, preview, duration_sec, started_at, ended_at, uploaded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING id`,
      )
      .get(
        kind,
        sourceId,
        uploader,
        cleanHostname(hostname),
        parsed.meta.map,
        parsed.meta.arena || null,
        parsed.meta.gamemode,
        parsed.meta.format,
        parsed.meta.aborted ? 1 : 0,
        JSON.stringify(parsed.players.map((p) => p.name)),
        preview ? JSON.stringify(preview) : null,
        Number.isFinite(parsed.meta.durationSeconds) ? parsed.meta.durationSeconds : null,
        parsed.meta.startedAt || null,
        parsed.meta.endedAt || null,
        new Date().toISOString(),
      ) as { id: number };

    db.query(
      `INSERT INTO log_data (log_id, parser, parser_version, parsed_data, raw_log)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(
      row.id,
      MGE_PARSER.name,
      MGE_PARSER.version,
      JSON.stringify(parsed),
      gzipSync(Buffer.from(storedText, 'utf8')),
    );

    const addPlayer = db.query(
      'INSERT OR REPLACE INTO log_players (log_id, steam_id, name) VALUES (?, ?, ?)',
    );
    for (const player of parsed.players) addPlayer.run(row.id, player.steamId, player.name);

    db.query('DELETE FROM rejected_uploads WHERE kind = ? AND source_id = ?').run(kind, sourceId);
    return row.id;
  });

  try {
    return { id: insert(), created: true };
  } catch (err) {
    // Two uploads of the same match can race; the loser returns the winner's log.
    const raced = findLogId(db, kind, sourceId);
    if (raced !== null) return { id: raced, created: false };
    throw err;
  }
}

export function getLog(db: Database, id: number): LogDetail | null {
  const row = db
    .query(
      `SELECT ${SUMMARY_COLUMNS}, d.parsed_data
       FROM logs JOIN log_data d ON d.log_id = logs.id
       WHERE logs.id = ?`,
    )
    .get(id) as (LogRow & { parsed_data: string }) | null;
  if (!row) return null;
  return {
    ...toSummary(row),
    kind: row.kind,
    parsedData: JSON.parse(row.parsed_data) as ParsedMatch,
  };
}

export function getRawLog(db: Database, id: number): string | null {
  const row = db.query('SELECT raw_log FROM log_data WHERE log_id = ?').get(id) as {
    raw_log: Uint8Array;
  } | null;
  if (!row) return null;
  return gunzipSync(row.raw_log).toString('utf8');
}

export function listLogs(
  db: Database,
  page: number = 1,
): { logs: MatchLogSummary[]; total: number; totalPages: number } {
  const offset = (page - 1) * LOGS_PER_PAGE;
  const rows = db
    .query(`SELECT ${SUMMARY_COLUMNS} FROM logs ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(LOGS_PER_PAGE, offset) as LogRow[];
  const { count } = db.query('SELECT COUNT(*) AS count FROM logs').get() as { count: number };
  return {
    logs: rows.map(toSummary),
    total: count,
    totalPages: Math.ceil(count / LOGS_PER_PAGE),
  };
}

/** Lists the logs a player appears in. steamId64 is the 17-digit SteamID. */
export function listLogsByPlayer(
  db: Database,
  steamId64: string,
  page: number = 1,
): { logs: MatchLogSummary[]; total: number; totalPages: number; playerName: string | null } {
  const steamId3 = steamId3FromSteamId64(steamId64);
  const offset = (page - 1) * LOGS_PER_PAGE;
  const rows = db
    .query(
      `SELECT ${SUMMARY_COLUMNS} FROM logs
       WHERE id IN (SELECT log_id FROM log_players WHERE steam_id = ?)
       ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .all(steamId3, LOGS_PER_PAGE, offset) as LogRow[];
  const { count } = db
    .query('SELECT COUNT(*) AS count FROM log_players WHERE steam_id = ?')
    .get(steamId3) as { count: number };
  const latest = db
    .query('SELECT name FROM log_players WHERE steam_id = ? ORDER BY log_id DESC LIMIT 1')
    .get(steamId3) as { name: string } | null;
  return {
    logs: rows.map(toSummary),
    total: count,
    totalPages: Math.ceil(count / LOGS_PER_PAGE),
    playerName: latest?.name ?? null,
  };
}
