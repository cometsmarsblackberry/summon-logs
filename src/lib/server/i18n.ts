import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_LOCALE,
  isLocale,
  SUPPORTED_LOCALES,
  type Locale,
  type Messages,
} from '#lib/i18n/index.js';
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
import { getConfig } from './config.js';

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

// An operator can reword some strings without changing the repository: one
// JSON file per language in STRINGS_DIR (`en.json`, `fi.json`, ...), laid out
// like the files in src/lib/i18n/locales but holding only the strings to
// change. A language without a file keeps the site's own wording.

/** The operator's wording, per language, as flat keys. */
export type StringOverrides = Partial<Record<Locale, Messages>>;

function isNestedMessages(value: unknown): value is NestedMessages {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((item) => typeof item === 'string' || isNestedMessages(item))
  );
}

function placeholders(text: string): string {
  return [...text.matchAll(/\{(\w+)\}/g)]
    .map((match) => `{${match[1]}}`)
    .sort()
    .join(' ');
}

/** Reads the override files, checking each string against the site's own. */
export function loadStringOverrides(dir: string): StringOverrides {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return {};

  const overrides: StringOverrides = {};
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith('.json')) continue;
    const name = file.slice(0, -'.json'.length);
    if (!isLocale(name)) {
      throw new Error(`STRINGS_DIR: ${file} is not named after a supported language, e.g. en.json`);
    }
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    } catch (error) {
      throw new Error(`STRINGS_DIR: ${file} is not valid JSON: ${(error as Error).message}`);
    }
    if (!isNestedMessages(data)) {
      throw new Error(`STRINGS_DIR: ${file} must hold an object of strings, like en.json in the source`);
    }
    const messages = flattenMessages(data);
    for (const [key, text] of Object.entries(messages)) {
      const original = english[key];
      if (original === undefined) {
        throw new Error(`STRINGS_DIR: ${file} changes "${key}", which is not one of the site's strings`);
      }
      if (text.trim() === '') {
        throw new Error(`STRINGS_DIR: ${file} leaves "${key}" empty`);
      }
      const expected = placeholders(original);
      if (placeholders(text) !== expected) {
        throw new Error(
          `STRINGS_DIR: ${file}: "${key}" must have the placeholders of the original: ${expected || 'none'}`,
        );
      }
    }
    overrides[name] = messages;
  }
  return overrides;
}

let overrides: StringOverrides | undefined;

/** The override files, read once at startup; restart the site after changing them. */
export function getStringOverrides(): StringOverrides {
  overrides ??= loadStringOverrides(getConfig().stringsDir);
  return overrides;
}

const NO_OVERRIDES: StringOverrides = {};
const cache = new WeakMap<StringOverrides, Map<Locale, Messages>>();

/**
 * All strings of a language, with English filling in any that are missing.
 * The operator's wording replaces the site's own language by language, so an
 * English override reaches another language only where English is shown.
 */
export function messagesFor(locale: Locale, operator: StringOverrides = NO_OVERRIDES): Messages {
  let byLocale = cache.get(operator);
  if (!byLocale) {
    byLocale = new Map();
    cache.set(operator, byLocale);
  }
  let messages = byLocale.get(locale);
  if (!messages) {
    messages = {
      ...english,
      ...operator[DEFAULT_LOCALE],
      ...flattenMessages(SOURCES[locale]),
      ...operator[locale],
    };
    byLocale.set(locale, messages);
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
