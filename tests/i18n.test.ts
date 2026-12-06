import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createI18n,
  dateTimeFormat,
  formatMessage,
  messageParts,
  negotiateLocale,
  SUPPORTED_LOCALES,
  LOCALE_NAMES,
} from '../src/lib/i18n/index.ts';
import {
  loadStringOverrides,
  localeSources,
  localRedirectPath,
  messagesFor,
} from '../src/lib/server/i18n.ts';

describe('negotiateLocale', () => {
  it('prefers the cookie', () => {
    expect(negotiateLocale('fi', 'ja,en;q=0.5')).toBe('fi');
  });

  it('ignores an unknown cookie', () => {
    expect(negotiateLocale('xx', 'sv-SE,sv;q=0.9')).toBe('sv');
  });

  it('matches Accept-Language exactly, then by language', () => {
    expect(negotiateLocale(undefined, 'fil')).toBe('fil');
    expect(negotiateLocale(undefined, 'pt-BR,pt;q=0.9,en;q=0.8')).toBe('pt');
    expect(negotiateLocale(undefined, 'de-DE, ko-KR;q=0.7')).toBe('ko');
  });

  it('falls back to English', () => {
    expect(negotiateLocale(undefined, null)).toBe('en');
    expect(negotiateLocale(undefined, 'de-DE,fr;q=0.8')).toBe('en');
  });
});

describe('locale files', () => {
  const sources = localeSources();
  const english = sources.en;
  const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

  it('has a name for every language', () => {
    expect(Object.keys(LOCALE_NAMES).sort()).toEqual([...SUPPORTED_LOCALES].sort());
  });

  for (const locale of SUPPORTED_LOCALES) {
    it(`${locale} has every English string, with the same placeholders`, () => {
      const messages = sources[locale];
      expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort());
      for (const [key, text] of Object.entries(english)) {
        expect({ key, placeholders: placeholders(messages[key]) }).toEqual({
          key,
          placeholders: placeholders(text),
        });
        expect(messages[key].trim()).not.toBe('');
      }
    });
  }

  it('fills in missing strings with English', () => {
    expect(messagesFor('fi')['log.match_flow']).toBe('Ottelun kulku');
    expect(Object.keys(messagesFor('ja')).length).toBe(Object.keys(english).length);
  });
});

describe('loadStringOverrides', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'summon-logs-strings-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('has no overrides without the directory or its files', () => {
    expect(loadStringOverrides(join(dir, 'missing'))).toEqual({});
    expect(loadStringOverrides(dir)).toEqual({});
    writeFileSync(join(dir, 'README.txt'), 'notes');
    expect(loadStringOverrides(dir)).toEqual({});
    expect(loadStringOverrides(join(dir, 'README.txt'))).toEqual({});
  });

  it('reads one file per language as flat keys', () => {
    writeFileSync(join(dir, 'en.json'), '{ "nav": { "reserve_server": "Free TF2 servers" } }');
    writeFileSync(join(dir, 'fi.json'), '{ "nav": { "reserve_server": "Ilmaisia palvelimia" } }');
    expect(loadStringOverrides(dir)).toEqual({
      en: { 'nav.reserve_server': 'Free TF2 servers' },
      fi: { 'nav.reserve_server': 'Ilmaisia palvelimia' },
    });
  });

  it('rejects a file not named after a supported language', () => {
    writeFileSync(join(dir, 'de.json'), '{}');
    expect(() => loadStringOverrides(dir)).toThrow(/de\.json is not named after a supported language/);
  });

  it('rejects a file that is not an object of strings', () => {
    writeFileSync(join(dir, 'en.json'), '{ "nav": ');
    expect(() => loadStringOverrides(dir)).toThrow(/en\.json is not valid JSON/);
    writeFileSync(join(dir, 'en.json'), '{ "nav": { "reserve_server": 1 } }');
    expect(() => loadStringOverrides(dir)).toThrow(/en\.json must hold an object of strings/);
    writeFileSync(join(dir, 'en.json'), '["Free TF2 servers"]');
    expect(() => loadStringOverrides(dir)).toThrow(/en\.json must hold an object of strings/);
  });

  it("rejects strings the site doesn't have, and empty ones", () => {
    writeFileSync(join(dir, 'en.json'), '{ "nav": { "reserve_servers": "Free TF2 servers" } }');
    expect(() => loadStringOverrides(dir)).toThrow(/"nav\.reserve_servers", which is not one of/);
    writeFileSync(join(dir, 'en.json'), '{ "nav": { "reserve_server": " " } }');
    expect(() => loadStringOverrides(dir)).toThrow(/leaves "nav\.reserve_server" empty/);
  });

  it("requires the original's placeholders", () => {
    writeFileSync(join(dir, 'en.json'), '{ "footer": { "credits": "Adapted from {mge_tf}." } }');
    expect(() => loadStringOverrides(dir)).toThrow(/"footer\.credits" must have the placeholders/);
    writeFileSync(join(dir, 'en.json'), '{ "nav": { "reserve_server": "Free {game} servers" } }');
    expect(() => loadStringOverrides(dir)).toThrow(/placeholders of the original: none/);
    writeFileSync(join(dir, 'en.json'), '{ "footer": { "credits": "{parser} and {mge_tf}" } }');
    expect(loadStringOverrides(dir).en?.['footer.credits']).toBe('{parser} and {mge_tf}');
  });
});

describe('messagesFor with overrides', () => {
  const overrides = {
    en: { 'nav.reserve_server': 'Free TF2 servers' },
    ja: { 'nav.reserve_server': '無料TF2サーバー' },
  };

  it("uses the operator's wording in its language", () => {
    expect(messagesFor('en', overrides)['nav.reserve_server']).toBe('Free TF2 servers');
    expect(messagesFor('ja', overrides)['nav.reserve_server']).toBe('無料TF2サーバー');
    expect(messagesFor('en', overrides)['log.match_flow']).toBe(messagesFor('en')['log.match_flow']);
  });

  it("keeps another language's own wording over an English override", () => {
    expect(messagesFor('fi', overrides)['nav.reserve_server']).toBe('Varaa palvelin');
  });

  it('leaves the strings without overrides as they were', () => {
    expect(messagesFor('en')['nav.reserve_server']).toBe('Reserve a server');
  });
});

describe('formatMessage and messageParts', () => {
  it('fills in placeholders and leaves unknown ones', () => {
    expect(formatMessage('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });

  it('splits a message at its placeholders', () => {
    expect(messageParts('{player} のログを表示中')).toEqual([{ name: 'player' }, ' のログを表示中']);
    expect(messageParts('From {a}. With {b}.')).toEqual(['From ', { name: 'a' }, '. With ', { name: 'b' }, '.']);
  });
});

describe('createI18n', () => {
  it('formats numbers for the language', () => {
    const en = createI18n(() => ({ locale: 'en', messages: messagesFor('en') }));
    const fi = createI18n(() => ({ locale: 'fi', messages: messagesFor('fi') }));
    expect(en.percent(45.25)).toBe('45.3%');
    expect(fi.percent(45.25)).toMatch(/^45,3\s%$/);
    expect(en.number(12345)).toBe('12,345');
    expect(fi.t('log.duration', { minutes: 2, seconds: 5 })).toBe('2 min 5 s');
    expect(fi.t('no.such.key')).toBe('no.such.key');
  });

  it('writes English dates day first, like Summon', () => {
    const date = new Date('2026-11-27T18:05:00Z');
    expect(dateTimeFormat('en', 'UTC').format(date)).toBe('27/11/2026, 18:05');
  });
});

describe('localRedirectPath', () => {
  it('keeps paths on this site', () => {
    expect(localRedirectPath('/')).toBe('/');
    expect(localRedirectPath('/42')).toBe('/42');
    expect(localRedirectPath('/?player=76561197960287930&page=2')).toBe(
      '/?player=76561197960287930&page=2',
    );
  });

  it('refuses other sites and anything else', () => {
    expect(localRedirectPath('//example.com/x')).toBe('/');
    expect(localRedirectPath('/\\example.com')).toBe('/');
    expect(localRedirectPath('https://example.com/')).toBe('/');
    expect(localRedirectPath(null)).toBe('/');
    expect(localRedirectPath(undefined)).toBe('/');
  });
});
