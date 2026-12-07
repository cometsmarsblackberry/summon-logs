import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { getConfig } from './config.js';

// An operator can restyle the site without changing the repository. THEME_DIR
// holds a theme.css, which every page loads after the site's own styles, and
// the files it refers to, such as fonts and images. The site's own styles are
// all in cascade layers, so the theme's rules win over them without
// !important. The files are served under /theme/<version>/, and the version
// changes whenever a file does, so browsers can keep them until then.

export const THEME_STYLESHEET = 'theme.css';

/** Served file types. Other files in the directory, such as notes, are left out. */
export const THEME_CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/vnd.microsoft.icon',
  '.txt': 'text/plain; charset=utf-8',
};

/** The theme is kept in memory, so a directory meant for something else is refused. */
export const MAX_THEME_BYTES = 32 * 1024 * 1024;

export interface ThemeFile {
  body: Uint8Array<ArrayBuffer>;
  contentType: string;
}

export interface Theme {
  /** Changes whenever one of the files does. */
  version: string;
  /** The served files by their path in the directory, with / between folders. */
  files: Map<string, ThemeFile>;
}

function byName(a: { name: string }, b: { name: string }): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

function readFiles(dir: string, prefix: string, files: Map<string, ThemeFile>, total: { bytes: number }) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort(byName)) {
    // Hidden files and folders, such as .DS_Store or .git, are not part of the theme.
    if (entry.name.startsWith('.')) continue;
    const fullPath = join(dir, entry.name);
    const path = prefix + entry.name;
    if (entry.isDirectory()) {
      readFiles(fullPath, `${path}/`, files, total);
      continue;
    }
    const contentType = THEME_CONTENT_TYPES[extname(entry.name).toLowerCase()];
    if (!contentType) continue;
    // A link to a file is followed, as in a Kubernetes ConfigMap volume.
    if (!entry.isFile() && !(entry.isSymbolicLink() && statSync(fullPath).isFile())) continue;
    const body = readFileSync(fullPath);
    total.bytes += body.byteLength;
    if (total.bytes > MAX_THEME_BYTES) {
      throw new Error(
        `THEME_DIR: the theme's files are larger than ${MAX_THEME_BYTES / 1024 / 1024} MB; is it the right directory?`,
      );
    }
    files.set(path, { body, contentType });
  }
}

/** Reads the theme, or returns null when the directory has no files to serve. */
export function loadTheme(dir: string): Theme | null {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return null;

  const files = new Map<string, ThemeFile>();
  readFiles(dir, '', files, { bytes: 0 });
  if (files.size === 0) return null;
  if (!files.has(THEME_STYLESHEET)) {
    throw new Error(`THEME_DIR: ${THEME_STYLESHEET} is missing; the theme's other files are used from it`);
  }

  const hash = createHash('sha256');
  for (const [path, file] of files) {
    hash.update(`${path}\0${file.body.byteLength}\0`).update(file.body);
  }
  return { version: hash.digest('hex').slice(0, 16), files };
}

/** The tag that loads the theme on every page, after the site's own styles. */
export function themeStylesheetTag(theme: Theme): string {
  return `<link rel="stylesheet" href="/theme/${theme.version}/${THEME_STYLESHEET}" />`;
}

/** Serves a file of the theme at /theme/<version>/<path>. */
export function themeFileResponse(theme: Theme | null, version: string, path: string): Response {
  const file = theme?.files.get(path);
  if (!theme || !file) return new Response(null, { status: 404 });

  return new Response(file.body, {
    headers: {
      'Content-Type': file.contentType,
      // A page loaded before a restart may ask for an older version. It gets
      // the current file, which is not kept, so the next page asks again.
      'Cache-Control': version === theme.version ? 'public, max-age=31536000, immutable' : 'no-cache',
      // The files are the operator's, but an SVG opened on its own would
      // otherwise run in this site's origin.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}

let cached: Theme | null | undefined;

/** The theme, read once at startup; restart the site after changing it. */
export function getTheme(): Theme | null {
  if (cached === undefined) cached = loadTheme(getConfig().themeDir);
  return cached;
}
