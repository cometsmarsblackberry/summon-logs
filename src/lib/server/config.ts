import { createHash } from 'node:crypto';

export interface UploadKey {
  /** Short label stored with each log to show which uploader sent it. */
  name: string;
  /** SHA-256 of the key, so keys are compared in constant time. */
  hash: Buffer;
}

export interface Config {
  publicUrl: string;
  databasePath: string;
  /** Directory with the operator's privacy policy, one HTML file per language. */
  privacyDir: string;
  /** The operator's privacy policy on another site, used instead of privacyDir. */
  privacyUrl: string | null;
  /** Directory with the operator's own wording for some strings, one JSON file per language. */
  stringsDir: string;
  /** Directory with the operator's theme: theme.css and the files it uses. */
  themeDir: string;
  uploadKeys: UploadKey[];
  uploadsPerMinute: number;
  siteName: string;
  homeUrl: string | null;
  discordUrl: string | null;
  sourceUrl: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  ogImageUrl: string | null;
}

const MIN_KEY_LENGTH = 32;
const KEY_NAME_RE = /^[a-z0-9_-]{1,32}$/;
const DEFAULT_SOURCE_URL = 'https://github.com/cometsmarsblackberry/summon-logs';

export function hashKey(key: string): Buffer {
  return createHash('sha256').update(key, 'utf8').digest();
}

/** Parses UPLOAD_KEYS, a comma-separated list of name:key pairs. */
export function parseUploadKeys(spec: string | undefined): UploadKey[] {
  const keys: UploadKey[] = [];
  const names = new Set<string>();
  for (const entry of (spec ?? '').split(',')) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const sep = trimmed.indexOf(':');
    const name = sep > 0 ? trimmed.slice(0, sep).trim() : '';
    const key = sep > 0 ? trimmed.slice(sep + 1).trim() : '';
    if (!KEY_NAME_RE.test(name)) {
      throw new Error(`UPLOAD_KEYS: "${name || trimmed}" is not a valid key name (a-z, 0-9, _ or -)`);
    }
    if (key.length < MIN_KEY_LENGTH) {
      throw new Error(`UPLOAD_KEYS: the key for "${name}" must be at least ${MIN_KEY_LENGTH} characters`);
    }
    if (names.has(name)) throw new Error(`UPLOAD_KEYS: "${name}" appears more than once`);
    names.add(name);
    keys.push({ name, hash: hashKey(key) });
  }
  return keys;
}

function optionalUrl(name: string, value: string | undefined, publicUrl?: string): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed, trimmed.startsWith('/') ? publicUrl : undefined);
  } catch {
    throw new Error(`${name} must be an absolute URL${publicUrl ? ' or a path starting with /' : ''}`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`${name} must be an http or https URL`);
  }
  return publicUrl ? url.href : trimmed.replace(/\/+$/, '');
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const publicUrl = optionalUrl('PUBLIC_URL', env.PUBLIC_URL);
  if (!publicUrl) throw new Error('PUBLIC_URL is required, e.g. https://logs.example.com');

  const uploadsPerMinute = Number(env.UPLOAD_RATE_LIMIT ?? '300');
  if (!Number.isInteger(uploadsPerMinute) || uploadsPerMinute < 1) {
    throw new Error('UPLOAD_RATE_LIMIT must be a positive integer');
  }

  return {
    publicUrl,
    databasePath: env.DATABASE_PATH?.trim() || './data/logs.db',
    privacyDir: env.PRIVACY_DIR?.trim() || './privacy',
    privacyUrl: optionalUrl('PRIVACY_URL', env.PRIVACY_URL),
    stringsDir: env.STRINGS_DIR?.trim() || './strings',
    themeDir: env.THEME_DIR?.trim() || './theme',
    uploadKeys: parseUploadKeys(env.UPLOAD_KEYS),
    uploadsPerMinute,
    siteName: env.SITE_NAME?.trim() || 'Summon Logs',
    homeUrl: optionalUrl('HOME_URL', env.HOME_URL),
    discordUrl: optionalUrl('DISCORD_URL', env.DISCORD_URL),
    sourceUrl: optionalUrl('SOURCE_URL', env.SOURCE_URL) ?? DEFAULT_SOURCE_URL,
    logoUrl: optionalUrl('LOGO_URL', env.LOGO_URL, publicUrl),
    faviconUrl: optionalUrl('FAVICON_URL', env.FAVICON_URL, publicUrl),
    ogImageUrl: optionalUrl('OG_IMAGE_URL', env.OG_IMAGE_URL, publicUrl),
  };
}

let cached: Config | null = null;

export function getConfig(): Config {
  cached ??= loadConfig();
  return cached;
}
