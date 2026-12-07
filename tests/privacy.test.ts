import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPrivacyPages, privacyLink, privacyPageFor } from '../src/lib/server/privacy.ts';

describe('loadPrivacyPages', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'summon-logs-privacy-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('has no page without the directory or its files', () => {
    expect(loadPrivacyPages(join(dir, 'missing'))).toBeNull();
    expect(loadPrivacyPages(dir)).toBeNull();
    writeFileSync(join(dir, 'README.txt'), 'notes');
    expect(loadPrivacyPages(dir)).toBeNull();
  });

  it('reads one file per language', () => {
    writeFileSync(join(dir, 'en.html'), '<p>English</p>');
    writeFileSync(join(dir, 'fi.html'), '<p>Suomi</p>');
    writeFileSync(join(dir, 'notes.md'), 'ignored');
    expect(loadPrivacyPages(dir)).toEqual({ en: '<p>English</p>', fi: '<p>Suomi</p>' });
  });

  it('requires English, which the other languages fall back to', () => {
    writeFileSync(join(dir, 'fi.html'), '<p>Suomi</p>');
    expect(() => loadPrivacyPages(dir)).toThrow(/en\.html is missing/);
  });

  it('rejects a file not named after a supported language', () => {
    writeFileSync(join(dir, 'en.html'), '<p>English</p>');
    writeFileSync(join(dir, 'de.html'), '<p>Deutsch</p>');
    expect(() => loadPrivacyPages(dir)).toThrow(/de\.html is not named after a supported language/);
  });

  it('ignores a path that is not a directory', () => {
    writeFileSync(join(dir, 'file'), '');
    expect(loadPrivacyPages(join(dir, 'file'))).toBeNull();
  });
});

describe('privacyPageFor', () => {
  const pages = { en: '<p>English</p>', fi: '<p>Suomi</p>' };

  it("picks the visitor's language, or English", () => {
    expect(privacyPageFor(pages, 'fi')).toEqual({ html: '<p>Suomi</p>', locale: 'fi' });
    expect(privacyPageFor(pages, 'ja')).toEqual({ html: '<p>English</p>', locale: 'en' });
  });
});

describe('privacyLink', () => {
  const pages = { en: '<p>English</p>' };

  it('links to PRIVACY_URL, the policy from PRIVACY_DIR, or nothing', () => {
    expect(privacyLink('https://example.com/privacy', null)).toBe('https://example.com/privacy');
    expect(privacyLink(null, pages)).toBe('/privacy');
    expect(privacyLink(null, null)).toBeNull();
  });

  it('refuses a policy in both places', () => {
    expect(() => privacyLink('https://example.com/privacy', pages)).toThrow(/use one or the other/);
  });
});
