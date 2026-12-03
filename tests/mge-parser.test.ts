import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '../src/lib/server/parsers/mge/parser.ts';
import { parseMgeLog, ParseError } from '../src/lib/server/parsers/index.ts';

const FIXTURES = join(import.meta.dir, 'fixtures', 'mge');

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
      expect(parse(log)).toEqual(expected);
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
