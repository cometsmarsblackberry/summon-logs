import { describe, expect, it } from 'bun:test';
import { findUploadKey, RateLimiter } from '../src/lib/server/auth.ts';
import { loadConfig, parseUploadKeys } from '../src/lib/server/config.ts';

const LONG = 'a'.repeat(32);

describe('parseUploadKeys', () => {
  it('parses name:key pairs', () => {
    const keys = parseUploadKeys(` prod:${LONG} , beta:${'b'.repeat(40)},`);
    expect(keys.map((k) => k.name)).toEqual(['prod', 'beta']);
  });

  it('allows no keys', () => {
    expect(parseUploadKeys(undefined)).toEqual([]);
    expect(parseUploadKeys('')).toEqual([]);
  });

  it('rejects short keys, bad names and duplicates', () => {
    expect(() => parseUploadKeys('prod:short')).toThrow(/at least 32/);
    expect(() => parseUploadKeys(`Prod Key:${LONG}`)).toThrow(/not a valid key name/);
    expect(() => parseUploadKeys(LONG)).toThrow(/not a valid key name/);
    expect(() => parseUploadKeys(`a:${LONG},a:${LONG}`)).toThrow(/more than once/);
  });
});

describe('findUploadKey', () => {
  const keys = parseUploadKeys(`prod:${LONG},beta:${'b'.repeat(32)}`);

  it('finds the matching key', () => {
    expect(findUploadKey(`Bearer ${'b'.repeat(32)}`, keys)?.name).toBe('beta');
    expect(findUploadKey(`Bearer ${LONG}`, keys)?.name).toBe('prod');
  });

  it('returns null for anything else', () => {
    expect(findUploadKey(null, keys)).toBeNull();
    expect(findUploadKey(LONG, keys)).toBeNull();
    expect(findUploadKey(`Bearer ${LONG}a`, keys)).toBeNull();
    expect(findUploadKey(`Bearer ${LONG}`, [])).toBeNull();
  });
});

describe('RateLimiter', () => {
  it('limits each uploader per window', () => {
    const limiter = new RateLimiter(2, 1000);
    expect(limiter.take('a', 0)).toBe(true);
    expect(limiter.take('a', 10)).toBe(true);
    expect(limiter.take('a', 20)).toBe(false);
    expect(limiter.take('b', 20)).toBe(true);
    expect(limiter.take('a', 1000)).toBe(true);
  });
});

describe('loadConfig', () => {
  it('needs PUBLIC_URL', () => {
    expect(() => loadConfig({})).toThrow(/PUBLIC_URL is required/);
    expect(() => loadConfig({ PUBLIC_URL: 'logs.example.com' })).toThrow(/absolute URL/);
  });

  it('applies defaults and trims trailing slashes', () => {
    const config = loadConfig({ PUBLIC_URL: 'https://logs.example.com/' });
    expect(config.publicUrl).toBe('https://logs.example.com');
    expect(config.databasePath).toBe('./data/logs.db');
    expect(config.privacyDir).toBe('./privacy');
    expect(config.privacyUrl).toBeNull();
    expect(config.siteName).toBe('Summon Logs');
    expect(config.homeUrl).toBeNull();
    expect(config.sourceUrl).toBe('https://github.com/cometsmarsblackberry/summon-logs');
    expect(config.logoUrl).toBeNull();
    expect(config.faviconUrl).toBeNull();
    expect(config.ogImageUrl).toBeNull();
    expect(config.uploadKeys).toEqual([]);
  });

  it('loads branding URLs and resolves site paths', () => {
    const config = loadConfig({
      PUBLIC_URL: 'https://logs.example.com/',
      LOGO_URL: ' https://cdn.example.com/logo.svg?version=2 ',
      FAVICON_URL: '/branding/icon.svg',
      OG_IMAGE_URL: 'https://cdn.example.com/preview/',
    });
    expect(config.logoUrl).toBe('https://cdn.example.com/logo.svg?version=2');
    expect(config.faviconUrl).toBe('https://logs.example.com/branding/icon.svg');
    expect(config.ogImageUrl).toBe('https://cdn.example.com/preview/');
  });

  it('needs an absolute privacy policy URL', () => {
    const config = loadConfig({ PUBLIC_URL: 'https://x.test', PRIVACY_URL: ' https://example.com/privacy ' });
    expect(config.privacyUrl).toBe('https://example.com/privacy');
    expect(() => loadConfig({ PUBLIC_URL: 'https://x.test', PRIVACY_URL: '/privacy' })).toThrow(/absolute URL/);
  });

  it('rejects a bad rate limit', () => {
    expect(() => loadConfig({ PUBLIC_URL: 'https://x.test', UPLOAD_RATE_LIMIT: '0' })).toThrow();
  });
});
