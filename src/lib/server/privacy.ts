import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isLocale, type Locale } from '#lib/i18n/index.js';
import { getConfig } from './config.js';

// The privacy policy is the operator's own text, so it is not part of the
// repository. The operator puts one HTML fragment per language in PRIVACY_DIR
// (`en.html`, `fi.html`, ...), and /privacy shows the visitor's language, or
// English when there is none. Without the directory there is no privacy page.
// An operator whose policy is on another site, such as the main site the logs
// belong to, sets PRIVACY_URL instead, and the footer links there.

/** English is required, because the other languages fall back to it. */
export type PrivacyPages = Partial<Record<Locale, string>> & { en: string };

export interface PrivacyPage {
  html: string;
  /** The language the policy is written in, which may differ from the visitor's. */
  locale: Locale;
}

/** Reads the policy files, or returns null when the directory has none. */
export function loadPrivacyPages(dir: string): PrivacyPages | null {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return null;

  const pages: Partial<Record<Locale, string>> = {};
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith('.html')) continue;
    const name = file.slice(0, -'.html'.length);
    if (!isLocale(name)) {
      throw new Error(`PRIVACY_DIR: ${file} is not named after a supported language, e.g. en.html`);
    }
    pages[name] = readFileSync(join(dir, file), 'utf8');
  }

  if (Object.keys(pages).length === 0) return null;
  if (pages.en === undefined) {
    throw new Error('PRIVACY_DIR: en.html is missing; other languages fall back to it');
  }
  return pages as PrivacyPages;
}

/** The policy in the visitor's language, or in English. */
export function privacyPageFor(pages: PrivacyPages, locale: Locale): PrivacyPage {
  const html = pages[locale];
  return html === undefined ? { html: pages.en, locale: 'en' } : { html, locale };
}

/** Where the footer's Privacy link goes: PRIVACY_URL, /privacy, or nowhere. */
export function privacyLink(privacyUrl: string | null, pages: PrivacyPages | null): string | null {
  if (privacyUrl && pages) {
    throw new Error('PRIVACY_URL is set, but PRIVACY_DIR also has a privacy policy; use one or the other');
  }
  return privacyUrl ?? (pages ? '/privacy' : null);
}

let cached: PrivacyPages | null | undefined;

/** The policy files, read once at startup; restart the site after changing them. */
export function getPrivacyPages(): PrivacyPages | null {
  if (cached === undefined) cached = loadPrivacyPages(getConfig().privacyDir);
  return cached;
}

/** Where the footer's Privacy link goes, checked at startup. */
export function getPrivacyLink(): string | null {
  return privacyLink(getConfig().privacyUrl, getPrivacyPages());
}
