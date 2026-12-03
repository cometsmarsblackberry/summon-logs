import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale, type Messages } from '#lib/i18n/index.js';
import en from '#lib/i18n/locales/en.json';
import es from '#lib/i18n/locales/es.json';
import fil from '#lib/i18n/locales/fil.json';
import ms from '#lib/i18n/locales/ms.json';
import pt from '#lib/i18n/locales/pt.json';
import fi from '#lib/i18n/locales/fi.json';
import sv from '#lib/i18n/locales/sv.json';
import vi from '#lib/i18n/locales/vi.json';
import ja from '#lib/i18n/locales/ja.json';
import ko from '#lib/i18n/locales/ko.json';
import th from '#lib/i18n/locales/th.json';

type NestedMessages = { [key: string]: string | NestedMessages };

const SOURCES: Record<Locale, NestedMessages> = { en, es, fil, ms, pt, fi, sv, vi, ja, ko, th };

/** Flattens `{ "log": { "weapons": "Weapons" } }` into `{ "log.weapons": "Weapons" }`. */
export function flattenMessages(data: NestedMessages, prefix = ''): Messages {
  const result: Messages = {};
  for (const [key, value] of Object.entries(data)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') result[fullKey] = value;
    else Object.assign(result, flattenMessages(value, fullKey));
  }
  return result;
}

const english = flattenMessages(SOURCES[DEFAULT_LOCALE]);
const cache = new Map<Locale, Messages>();

/** All strings of a language, with English filling in any that are missing. */
export function messagesFor(locale: Locale): Messages {
  let messages = cache.get(locale);
  if (!messages) {
    messages = { ...english, ...flattenMessages(SOURCES[locale]) };
    cache.set(locale, messages);
  }
  return messages;
}

/** Every language's own strings, without the English fallback. For tests. */
export function localeSources(): Record<Locale, Messages> {
  return Object.fromEntries(
    SUPPORTED_LOCALES.map((locale) => [locale, flattenMessages(SOURCES[locale])]),
  ) as Record<Locale, Messages>;
}

/**
 * The path to return to after changing the language: a path on this site
 * taken from the form, or the home page.
 */
export function localRedirectPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  const base = 'http://localhost';
  const url = new URL(value, base);
  return url.origin === base ? url.pathname + url.search : '/';
}
