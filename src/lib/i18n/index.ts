// Translations. The site uses the same languages as Summon
// (https://github.com/cometsmarsblackberry/summon): the language comes from the
// `lang` cookie set by the language menu, then the Accept-Language header.
// The strings live in ./locales/<code>.json; the server sends the strings of the
// selected language with the layout data, so the browser never loads the others.

export const SUPPORTED_LOCALES = [
  'en',
  'es',
  'fil',
  'ms',
  'pt',
  'fi',
  'sv',
  'vi',
  'ja',
  'ko',
  'th',
] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_COOKIE = 'lang';

// Names for the language menu: English first, then Latin-script languages
// alphabetically by native name, then the rest, in the order Summon uses.
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  es: 'Español',
  fil: 'Filipino',
  ms: 'Bahasa Melayu',
  pt: 'Português',
  fi: 'Suomi',
  sv: 'Svenska',
  vi: 'Tiếng Việt',
  ja: '日本語',
  ko: '한국어',
  th: 'ภาษาไทย',
};

/** Flat map of dot-separated keys to strings, e.g. `log.match_flow`. */
export type Messages = Record<string, string>;
export type MessageParams = Record<string, string | number>;
/** A piece of a message: literal text, or a `{placeholder}` to render. */
export type MessagePart = string | { name: string };

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/** Picks the language from the `lang` cookie, then the Accept-Language header. */
export function negotiateLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookie)) return cookie;
  for (const part of (acceptLanguage ?? '').split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase();
    if (isLocale(tag)) return tag;
    const language = tag.split('-')[0];
    if (isLocale(language)) return language;
  }
  return DEFAULT_LOCALE;
}

const PLACEHOLDER = /\{(\w+)\}/g;

/** Replaces `{name}` placeholders; unknown placeholders are left as they are. */
export function formatMessage(template: string, params?: MessageParams): string {
  if (!params) return template;
  return template.replace(PLACEHOLDER, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** Splits a message at its placeholders, for messages that contain links. */
export function messageParts(template: string): MessagePart[] {
  return template
    .split(/(\{\w+\})/)
    .filter((part) => part !== '')
    .map((part) => (/^\{\w+\}$/.test(part) ? { name: part.slice(1, -1) } : part));
}

/** The Intl locale for a site language. English dates are day/month/year, as on Summon. */
export function intlLocale(locale: Locale): string {
  return locale === 'en' ? 'en-GB' : locale;
}

/** Date and time format matching Summon's: numeric in English, the language's medium style otherwise. */
export function dateTimeFormat(locale: Locale, timeZone?: string): Intl.DateTimeFormat {
  const options: Intl.DateTimeFormatOptions =
    locale === 'en'
      ? {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }
      : { dateStyle: 'medium', timeStyle: 'short', hour12: false };
  return new Intl.DateTimeFormat(intlLocale(locale), timeZone ? { ...options, timeZone } : options);
}

export interface I18n {
  readonly locale: Locale;
  /** The translated string for `key`, or `key` itself if there is none. */
  t(key: string, params?: MessageParams): string;
  /** The translated string for `key`, split at its placeholders. */
  parts(key: string): MessagePart[];
  number(value: number, options?: Intl.NumberFormatOptions): string;
  /** Formats a percentage given as 0–100. */
  percent(value: number, fractionDigits?: number): string;
}

/**
 * Creates the translator used by components. `source` is read on every call,
 * so components re-render when the layout data changes.
 */
export function createI18n(source: () => { locale: Locale; messages: Messages }): I18n {
  const formats = new Map<string, Intl.NumberFormat>();
  function numberFormat(options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
    const locale = intlLocale(source().locale);
    const cacheKey = `${locale} ${JSON.stringify(options)}`;
    let format = formats.get(cacheKey);
    if (!format) {
      format = new Intl.NumberFormat(locale, options);
      formats.set(cacheKey, format);
    }
    return format;
  }

  return {
    get locale() {
      return source().locale;
    },
    t(key, params) {
      return formatMessage(source().messages[key] ?? key, params);
    },
    parts(key) {
      return messageParts(source().messages[key] ?? key);
    },
    number(value, options) {
      return numberFormat(options).format(value);
    },
    percent(value, fractionDigits = 1) {
      return numberFormat({
        style: 'percent',
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      }).format(value / 100);
    },
  };
}
