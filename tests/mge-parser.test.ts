import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '../src/lib/server/parsers/mge/parser.ts';
import { parseMgeLog, ParseError } from '../src/lib/server/parsers/index.ts';
import type { ClassChangeEvent, ParsedMatch } from '../src/lib/server/parsers/mge/types.ts';

const FIXTURES = join(import.meta.dir, 'fixtures', 'mge');

// What upstream's parser would return: without the player class lists and class
// change events that summon-logs adds.
function upstreamShape(match: ParsedMatch) {
  return {
    ...match,
    players: match.players.map(({ classes: _classes, ...player }) => player),
    events: match.events.filter((event) => event.type !== 'class_change'),
  };
}

// The fixtures are mge-logs-parser's own golden files, so these tests show the
// vendored copy still produces exactly what upstream expects.
describe('vendored mge-logs-parser', () => {
  const names = readdirSync(FIXTURES)
    .filter((f) => f.endsWith('.log'))
    .map((f) => f.slice(0, -'.log'.length));

  it('has fixtures to check', () => {
    expect(names.length).toBeGreaterThan(0);
  });

  for (const name of names) {
    it(`${name} matches its golden output`, () => {
      const log = readFileSync(join(FIXTURES, `${name}.log`), 'utf8');
      const expected = JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), 'utf8'));
      const parsed = parse(log);
      expect(upstreamShape(parsed)).toEqual(expected);
      for (const player of parsed.players) {
        expect(player.classes).toEqual([player.startClass]);
      }
    });
  }
});

describe('parseMgeLog', () => {
  it('rejects an empty log', () => {
    expect(() => parseMgeLog('  \n')).toThrow(new ParseError('empty log'));
  });

  it('rejects a log without a meta_data line', () => {
    expect(() =>
      parseMgeLog('L 04/28/2026 - 05:12:41: World triggered "Round_Start"\n'),
    ).toThrow(new ParseError('missing meta_data'));
  });

  it('rejects a log with no players', () => {
    const log =
      'L 04/28/2026 - 05:12:41: World triggered "meta_data" (matchid "x") (map "mge_test") ' +
      '(arena "A") (gamemode "mge") (fraglimit "20")\n';
    expect(() => parseMgeLog(log)).toThrow(new ParseError('log has no players'));
  });
});

// mge_logs (as patched in tf2-summon) writes a "changed role to" line when a player
// changes class during the duel, and an mge_score_change line for every point.
describe('class changes', () => {
  const at = (time: string, msg: string) => `L 12/04/2026 - 01:${time}: ${msg}`;
  const alpha = '"alpha<3><[U:1:900002]><Red>"';
  const bravo = '"bravo<4><[U:1:900003]><Blue>"';
  const score = (red: number, blu: number) =>
    `World triggered "mge_score_change" (red_score "${red}") (blu_score "${blu}")`;
  const log = [
    at('51:56', 'World triggered "meta_data" (matchid "m1") (map "mge_test") (arena "Test Arena [1v1 MGE]") (gamemode "mge") (fraglimit "3")'),
    at('51:56', `${alpha} changed role to "scout"`),
    at('51:56', `${bravo} changed role to "scout"`),
    at('52:04', score(1, 0)),
    at('52:04', `${alpha} killed ${bravo} with "scattergun" (attacker_position "0 0 0") (victim_position "0 0 0")`),
    at('52:04', `${bravo} spawned as "scout"`),
    // A switch while alive in a fight: MGEMod gives the opponent a point.
    at('52:06', `${alpha} changed role to "demoman"`),
    at('52:06', score(1, 1)),
    at('52:07', score(1, 2)),
    at('52:07', `${bravo} killed ${alpha} with "scattergun" (attacker_position "0 0 0") (victim_position "0 0 0")`),
    // A switch while dead: no point.
    at('52:07', `${alpha} changed role to "soldier"`),
    at('52:08', `${alpha} spawned as "soldier"`),
    at('52:10', score(2, 2)),
    at('52:10', `${bravo} committed suicide with "world" (attacker_position "0 0 0")`),
    // A class that only shows up in a spawn line still counts as used.
    at('52:11', `${bravo} spawned as "pyro"`),
    at('52:12', score(3, 2)),
    at('52:12', `${alpha} killed ${bravo} with "quake_rl" (attacker_position "0 0 0") (victim_position "0 0 0")`),
    at('52:12', 'World triggered "mge_match_end" (winner "[U:1:900002]") (loser "[U:1:900003]") (winner_score "3") (loser_score "2")'),
  ].join('\n');

  const parsed = parse(log);
  const player = (name: string) => parsed.players.find((p) => p.name === name)!;
  const changes = parsed.events.filter((e): e is ClassChangeEvent => e.type === 'class_change');

  it('keeps the class each player started with', () => {
    expect(player('alpha').startClass).toBe('scout');
    expect(player('bravo').startClass).toBe('scout');
  });

  it('lists every class each player used', () => {
    expect(player('alpha').classes).toEqual(['scout', 'demoman', 'soldier']);
    expect(player('bravo').classes).toEqual(['scout', 'pyro']);
  });

  it('records each change and the points they gave away', () => {
    expect(changes).toEqual([
      { type: 'class_change', timestamp: '2026-12-04T01:52:06Z', steamId: '[U:1:900002]', class: 'demoman', pointToOpponent: true },
      { type: 'class_change', timestamp: '2026-12-04T01:52:07Z', steamId: '[U:1:900002]', class: 'soldier', pointToOpponent: false },
    ]);
  });

  it('takes the final score from the match end', () => {
    expect(player('alpha').score).toBe(3);
    expect(player('bravo').score).toBe(2);
    expect(player('alpha').won).toBe(true);
  });

  it('does not count a point for the player who changed class', () => {
    const own = parse(
      [
        at('51:56', 'World triggered "meta_data" (matchid "m2") (map "mge_test") (arena "A") (gamemode "mge") (fraglimit "3")'),
        at('51:56', `${alpha} changed role to "scout"`),
        at('51:56', `${bravo} changed role to "scout"`),
        at('52:00', `${alpha} changed role to "demoman"`),
        at('52:00', score(1, 0)),
      ].join('\n'),
    );
    const change = own.events.find((e): e is ClassChangeEvent => e.type === 'class_change');
    expect(change?.pointToOpponent).toBe(false);
  });
});
