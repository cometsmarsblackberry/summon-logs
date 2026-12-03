import { describe, expect, it } from 'bun:test';
import {
  createI18n,
  dateTimeFormat,
  formatMessage,
  messageParts,
  negotiateLocale,
  SUPPORTED_LOCALES,
  LOCALE_NAMES,
} from '../src/lib/i18n/index.ts';
import { localeSources, localRedirectPath, messagesFor } from '../src/lib/server/i18n.ts';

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
