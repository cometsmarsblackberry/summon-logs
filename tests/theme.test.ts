import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  loadTheme,
  MAX_THEME_BYTES,
  themeFileResponse,
  themeStylesheetTag,
  type Theme,
} from '../src/lib/server/theme.ts';

describe('loadTheme', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'summon-logs-theme-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('has no theme without the directory or files to serve', () => {
    expect(loadTheme(join(dir, 'missing'))).toBeNull();
    expect(loadTheme(dir)).toBeNull();
    writeFileSync(join(dir, 'README.md'), 'notes');
    expect(loadTheme(dir)).toBeNull();
  });

  it('ignores a path that is not a directory', () => {
    writeFileSync(join(dir, 'theme.css'), 'body {}');
    expect(loadTheme(join(dir, 'theme.css'))).toBeNull();
  });

  it('reads theme.css and the files beside it, in folders too', () => {
    writeFileSync(join(dir, 'theme.css'), 'body { color: red }');
    mkdirSync(join(dir, 'fonts'));
    writeFileSync(join(dir, 'fonts', 'Inter.WOFF2'), 'font');
    writeFileSync(join(dir, 'logo.svg'), '<svg/>');
    const theme = loadTheme(dir)!;
    expect([...theme.files.keys()]).toEqual(['fonts/Inter.WOFF2', 'logo.svg', 'theme.css']);
    expect(theme.files.get('fonts/Inter.WOFF2')?.contentType).toBe('font/woff2');
    expect(theme.files.get('logo.svg')?.contentType).toBe('image/svg+xml');
    expect(new TextDecoder().decode(theme.files.get('theme.css')?.body)).toBe('body { color: red }');
  });

  it('leaves out hidden files and file types it does not serve', () => {
    writeFileSync(join(dir, 'theme.css'), 'body {}');
    writeFileSync(join(dir, '.DS_Store'), '');
    mkdirSync(join(dir, '.git'));
    writeFileSync(join(dir, '.git', 'old.css'), '');
    writeFileSync(join(dir, 'notes.md'), '');
    writeFileSync(join(dir, 'script.js'), '');
    expect([...loadTheme(dir)!.files.keys()]).toEqual(['theme.css']);
  });

  it('follows links to files', () => {
    mkdirSync(join(dir, '..data'));
    writeFileSync(join(dir, '..data', 'theme.css'), 'body {}');
    symlinkSync(join(dir, '..data', 'theme.css'), join(dir, 'theme.css'));
    expect([...loadTheme(dir)!.files.keys()]).toEqual(['theme.css']);
  });

  it('requires theme.css, which the other files are used from', () => {
    writeFileSync(join(dir, 'logo.png'), 'png');
    expect(() => loadTheme(dir)).toThrow(/theme\.css is missing/);
  });

  it('refuses a directory too large to keep in memory', () => {
    writeFileSync(join(dir, 'theme.css'), 'body {}');
    writeFileSync(join(dir, 'huge.png'), new Uint8Array(MAX_THEME_BYTES));
    expect(() => loadTheme(dir)).toThrow(/larger than 32 MB/);
  });

  it('changes the version when any file changes', () => {
    writeFileSync(join(dir, 'theme.css'), 'body {}');
    writeFileSync(join(dir, 'logo.png'), 'one');
    const first = loadTheme(dir)!.version;
    expect(first).toMatch(/^[0-9a-f]{16}$/);
    expect(loadTheme(dir)!.version).toBe(first);
    writeFileSync(join(dir, 'logo.png'), 'two');
    expect(loadTheme(dir)!.version).not.toBe(first);
  });
});

describe('themeStylesheetTag', () => {
  it('links theme.css under the version', () => {
    const theme: Theme = { version: '0123456789abcdef', files: new Map() };
    expect(themeStylesheetTag(theme)).toBe(
      '<link rel="stylesheet" href="/theme/0123456789abcdef/theme.css" />',
    );
  });
});

describe('themeFileResponse', () => {
  const theme: Theme = {
    version: 'current',
    files: new Map([
      ['theme.css', { body: new TextEncoder().encode('body {}'), contentType: 'text/css; charset=utf-8' }],
      ['fonts/a.woff2', { body: new Uint8Array([1, 2]), contentType: 'font/woff2' }],
    ]),
  };

  it('serves a file with its type, kept while the version is current', async () => {
    const response = themeFileResponse(theme, 'current', 'theme.css');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/css; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(response.headers.get('content-security-policy')).toContain('sandbox');
    expect(await response.text()).toBe('body {}');

    const font = themeFileResponse(theme, 'current', 'fonts/a.woff2');
    expect(new Uint8Array(await font.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
  });

  it('serves the current file to a page from an older version, without keeping it', () => {
    const response = themeFileResponse(theme, 'older', 'theme.css');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-cache');
  });

  it('has nothing else', () => {
    expect(themeFileResponse(theme, 'current', 'missing.css').status).toBe(404);
    expect(themeFileResponse(theme, 'current', '../theme.css').status).toBe(404);
    expect(themeFileResponse(theme, 'current', '').status).toBe(404);
    expect(themeFileResponse(null, 'current', 'theme.css').status).toBe(404);
  });
});
