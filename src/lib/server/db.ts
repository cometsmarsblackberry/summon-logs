import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { getConfig } from './config.js';

// Each entry upgrades the schema by one version. Append new entries; never edit old ones.
const MIGRATIONS: string[] = [
  `
  -- One row per uploaded log. kind is 'mge' for MGE duel logs; other kinds can follow.
  CREATE TABLE logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    source_id TEXT NOT NULL,      -- the uploader's own ID for the log (mge_logs' matchid)
    uploader TEXT NOT NULL,       -- name of the upload key that sent it
    hostname TEXT,
    map TEXT NOT NULL,
    arena TEXT,
    gamemode TEXT NOT NULL,
    format TEXT NOT NULL,
    aborted INTEGER NOT NULL DEFAULT 0,
    players TEXT NOT NULL,        -- JSON array of player names, for listings
    preview TEXT,                 -- JSON winner/loser summary, for listings
    duration_sec INTEGER,
    started_at TEXT,
    ended_at TEXT,
    uploaded_at TEXT NOT NULL,
    UNIQUE (kind, source_id)
  );

  -- Large columns live apart from logs so listings stay cheap.
  CREATE TABLE log_data (
    log_id INTEGER PRIMARY KEY REFERENCES logs (id) ON DELETE CASCADE,
    parser TEXT NOT NULL,
    parser_version TEXT NOT NULL,
    parsed_data TEXT NOT NULL,    -- JSON from the parser
    raw_log BLOB NOT NULL         -- gzip of the log as stored (after redaction)
  );

  CREATE TABLE log_players (
    log_id INTEGER NOT NULL REFERENCES logs (id) ON DELETE CASCADE,
    steam_id TEXT NOT NULL,       -- Steam3, e.g. [U:1:123]
    name TEXT NOT NULL,
    PRIMARY KEY (log_id, steam_id)
  );
  CREATE INDEX log_players_by_steam_id ON log_players (steam_id, log_id);

  -- Uploads the parser rejected. Uploaders retry failed uploads, so a log that
  -- cannot be parsed is answered from here instead of being parsed again,
  -- until the parser version changes.
  CREATE TABLE rejected_uploads (
    kind TEXT NOT NULL,
    source_id TEXT NOT NULL,
    parser_version TEXT NOT NULL,
    error TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 1,
    first_seen_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    PRIMARY KEY (kind, source_id)
  );
  `,
];

export function migrate(db: Database): void {
  const row = db.query('PRAGMA user_version').get() as { user_version: number };
  for (let version = row.user_version; version < MIGRATIONS.length; version++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[version]!);
      db.exec(`PRAGMA user_version = ${version + 1}`);
    })();
  }
}

export function openDatabase(path: string): Database {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true, strict: true });
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  migrate(db);
  return db;
}

let shared: Database | null = null;

export function getDb(): Database {
  shared ??= openDatabase(getConfig().databasePath);
  return shared;
}
