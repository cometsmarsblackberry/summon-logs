import { beforeEach, describe, expect, it } from 'bun:test';
import type { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openDatabase } from '../src/lib/server/db.ts';
import {
  getLog,
  getRawLog,
  listLogs,
  listLogsByPlayer,
  uploadMgeLog,
} from '../src/lib/server/logs.ts';
import { ParseError } from '../src/lib/server/parsers/index.ts';
import { redactAddresses, removeChat } from '../src/lib/server/redact.ts';

const FIXTURES = join(import.meta.dir, 'fixtures', 'mge');
const SOLDIER_LOG = readFileSync(join(FIXTURES, '1v1-soldier.log'), 'utf8');
const ABORTED_LOG = readFileSync(join(FIXTURES, '1v1-aborted-disconnect.log'), 'utf8');
// Has two chat lines from MedicMain: "!add" and "gg".
const CHAT_LOG = readFileSync(join(FIXTURES, '1v1-aborted-map-change.log'), 'utf8');
// SteamID64 of [U:1:900000011] (SoldierBoy in the fixture).
const SOLDIER_BOY_64 = String(76561197960265728n + 900000011n);

const CONNECT_LINE =
  'L 04/28/2026 - 05:12:42: "SoldierBoy<83><[U:1:900000011]><>" connected, address "203.0.113.9:27005"';

let db: Database;

beforeEach(() => {
  db = openDatabase(':memory:');
});

function upload(sourceId: string, logText = SOLDIER_LOG) {
  return uploadMgeLog(db, { sourceId, logText, hostname: 'Test #1 | Frankfurt', uploader: 'test' });
}

describe('uploadMgeLog', () => {
  it('stores a log and its summary', () => {
    const { id, created } = upload('260428051241f6e8');
    expect(created).toBe(true);

    const log = getLog(db, id)!;
    expect(log.kind).toBe('mge');
    expect(log.mgeMatchId).toBe('260428051241f6e8');
    expect(log.hostname).toBe('Test #1 | Frankfurt');
    expect(log.map).toBe('mge_triumph_beta7_rc1');
    expect(log.arena).toBe('Badlands Middle 1 [1v1 MGE]');
    expect(log.format).toBe('1v1');
    expect(log.aborted).toBe(false);
    expect(log.durationSec).toBe(168);
    expect(log.preview?.winner.names).toEqual(['SoldierBoy']);
    expect(log.preview?.winner.score).toBe(20);
    expect(log.preview?.loser.score).toBe(5);
    expect(log.parsedData.players).toHaveLength(2);
    expect(getRawLog(db, id)).toBe(SOLDIER_LOG);
  });

  it('returns the stored log when the same match is uploaded again', () => {
    const first = upload('260428051241f6e8');
    const second = upload('260428051241f6e8');
    expect(second).toEqual({ id: first.id, created: false });
    expect(listLogs(db).total).toBe(1);
  });

  it('stores aborted matches', () => {
    const { id } = upload('aborted1', ABORTED_LOG);
    expect(getLog(db, id)!.aborted).toBe(true);
  });

  it('removes player addresses before storing', () => {
    const lines = SOLDIER_LOG.split('\n');
    lines.splice(1, 0, CONNECT_LINE);
    const { id } = upload('withaddress', lines.join('\n'));
    const raw = getRawLog(db, id)!;
    expect(raw).not.toContain('203.0.113.9');
    expect(raw).toContain('connected, address "redacted"');
  });

  it('removes chat before storing', () => {
    const { id } = upload('withchat', CHAT_LOG);
    const raw = getRawLog(db, id)!;
    const chatLines = CHAT_LOG.split('\n').filter((line) => line.includes('" say "'));
    expect(chatLines).toHaveLength(2);
    expect(raw).toBe(CHAT_LOG.split('\n').filter((line) => !chatLines.includes(line)).join('\n'));
    expect(getLog(db, id)!.parsedData.chat).toEqual([]);
  });

  it('rejects an unparseable log and remembers the rejection', () => {
    expect(() => upload('broken', 'not a log\n')).toThrow(new ParseError('missing meta_data'));
    // A retry of the same match is answered from the rejection, even with a valid body.
    expect(() => upload('broken')).toThrow(new ParseError('missing meta_data'));
    const row = db.query('SELECT attempts FROM rejected_uploads WHERE source_id = ?').get('broken') as {
      attempts: number;
    };
    expect(row.attempts).toBe(2);
    expect(listLogs(db).total).toBe(0);
  });

  it('rejects an invalid match ID', () => {
    expect(() => upload('../etc/passwd')).toThrow(new ParseError('invalid matchid'));
  });

  it('cleans the hostname', () => {
    const { id } = uploadMgeLog(db, {
      sourceId: 'host',
      logText: SOLDIER_LOG,
      hostname: `  Name\u0007 with control  ${'x'.repeat(200)}`,
      uploader: 'test',
    });
    const hostname = getLog(db, id)!.hostname!;
    expect(hostname.startsWith('Name with control')).toBe(true);
    expect(hostname.length).toBe(128);
  });
});

describe('listing', () => {
  it('lists newest first and filters by player', () => {
    const a = upload('a');
    const b = upload('b', ABORTED_LOG);

    expect(listLogs(db).logs.map((l) => l.id)).toEqual([b.id, a.id]);

    const mine = listLogsByPlayer(db, SOLDIER_BOY_64);
    expect(mine.logs.map((l) => l.id)).toEqual([a.id]);
    expect(mine.total).toBe(1);
    expect(mine.playerName).toBe('SoldierBoy');

    const nobody = listLogsByPlayer(db, '76561197960265729');
    expect(nobody.logs).toEqual([]);
    expect(nobody.playerName).toBeNull();
  });
});

describe('redactAddresses', () => {
  it('redacts connect addresses only', () => {
    const say =
      'L 04/28/2026 - 05:12:43: "SoldierBoy<83><[U:1:900000011]><Red>" say "join 203.0.113.9:27015"';
    const bot = 'L 04/28/2026 - 05:12:44: "Bot<3><BOT><>" connected, address "none"';
    const out = redactAddresses([CONNECT_LINE, say, bot].join('\n'));
    expect(out.split('\n')).toEqual([
      CONNECT_LINE.replace('203.0.113.9:27005', 'redacted'),
      say,
      bot,
    ]);
  });

  it('keeps Windows line endings', () => {
    expect(redactAddresses(`${CONNECT_LINE}\r\nnext`)).toBe(
      `${CONNECT_LINE.replace('203.0.113.9:27005', 'redacted')}\r\nnext`,
    );
  });
});

describe('removeChat', () => {
  const TS = 'L 04/28/2026 - 05:12:43: ';

  it('drops all chat and keeps other lines', () => {
    const kept = [
      CONNECT_LINE,
      `${TS}"SoldierBoy<83><[U:1:900000011]><Red>" changed name to "say "hi""`,
      `${TS}"SoldierBoy<83><[U:1:900000011]><Red>" killed "Medic<84><[U:1:900000012]><Blue>" with "rocketlauncher"`,
    ];
    const chat = [
      `${TS}"SoldierBoy<83><[U:1:900000011]><Red>" say "gg"`,
      `${TS}"SoldierBoy<83><[U:1:900000011]><Red>" say_team "rematch?"`,
      `${TS}"Spec<85><[U:1:900000013]><Spectator>" say "nice"`,
      `${TS}"Joining<86><[U:1:900000014]><>" say "hi"`,
      `${TS}"Console<0><Console><Console>" say "server restarting"`,
      // A name with a fake player block in it cannot keep a chat line in.
      `${TS}"x<1><[U:1:1]><Red>" killed "<87><[U:1:900000015]><Red>" say "secret"`,
    ];
    expect(removeChat([kept[0], chat[0], kept[1], ...chat.slice(1), kept[2]].join('\n'))).toBe(
      kept.join('\n'),
    );
  });

  it('keeps Windows line endings and a trailing newline', () => {
    const say = `${TS}"SoldierBoy<83><[U:1:900000011]><Red>" say "gg"\r`;
    expect(removeChat(`a\r\n${say}\nb\r\n`)).toBe('a\r\nb\r\n');
  });
});
