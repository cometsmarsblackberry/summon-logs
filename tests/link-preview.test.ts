import { beforeEach, describe, expect, it } from 'bun:test';
import type { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createI18n, type Locale } from '../src/lib/i18n/index.ts';
import { openDatabase } from '../src/lib/server/db.ts';
import { messagesFor } from '../src/lib/server/i18n.ts';
import { getLog, uploadMgeLog } from '../src/lib/server/logs.ts';
import { logLinkPreview } from '../src/lib/utils/linkPreview.ts';

const FIXTURES = join(import.meta.dir, 'fixtures', 'mge');

let db: Database;

beforeEach(() => {
  db = openDatabase(':memory:');
});

function storedLog(fixture: string) {
  const logText = readFileSync(join(FIXTURES, `${fixture}.log`), 'utf8');
  const { id } = uploadMgeLog(db, { sourceId: fixture, logText, uploader: 'test' });
  return getLog(db, id)!;
}

function i18n(locale: Locale) {
  return createI18n(() => ({ locale, messages: messagesFor(locale) }));
}

describe('logLinkPreview', () => {
  it('names the winner and gives the score and match details', () => {
    const preview = logLinkPreview(storedLog('1v1-soldier'), i18n('en'));
    expect(preview.title).toBe('SoldierBoy defeated QuickScout 20–5');
    expect(preview.description).toBe(
      '1v1 MGE · mge_triumph_beta7_rc1 · Badlands Middle · 2m 48s · 28 Apr 2026',
    );
  });

  it('gives an aborted duel as RED against BLU', () => {
    const log = storedLog('1v1-aborted-disconnect');
    const preview = logLinkPreview(log, i18n('en'));
    const [red, blu] = [log.preview!.winner, log.preview!.loser];
    expect(red.team).toBe('Red');
    expect(preview.title).toBe(`${red.names[0]} ${red.score}–${blu.score} ${blu.names[0]}`);
    expect(preview.description.startsWith('Aborted · 1v1 MGE · ')).toBe(true);
  });

  it('has no title without two sides', () => {
    const log = { ...storedLog('1v1-soldier'), preview: null };
    expect(logLinkPreview(log, i18n('en')).title).toBeNull();
  });

  it('is written in the visitor language', () => {
    const preview = logLinkPreview(storedLog('1v1-soldier'), i18n('ja'));
    expect(preview.title).toBe('SoldierBoy が QuickScout に勝利 20–5');
    expect(preview.description).toContain('2分48秒');
    expect(preview.description).toContain('2026');
  });
});
