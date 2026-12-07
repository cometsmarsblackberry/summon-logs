import { beforeEach, describe, expect, it } from 'bun:test';
import type { Database } from 'bun:sqlite';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createI18n } from '../src/lib/i18n/index.ts';
import { openDatabase } from '../src/lib/server/db.ts';
import { messagesFor } from '../src/lib/server/i18n.ts';
import { getLog, uploadMgeLog } from '../src/lib/server/logs.ts';
import { fallbackFonts, previewFontFiles } from '../src/lib/server/previewFonts.ts';
import {
  cachedPreviewImage,
  PREVIEW_IMAGE_HEIGHT,
  PREVIEW_IMAGE_WIDTH,
  renderPreviewImage,
  type ClassIcons,
} from '../src/lib/server/previewImage.ts';

const FIXTURES = join(import.meta.dir, 'fixtures', 'mge');
const ICON_DIR = join(import.meta.dir, '..', 'src', 'lib', 'assets', 'icons', 'tf');

// The site inlines the icons with Vite; here they are read from disk.
const icons: ClassIcons = Object.fromEntries(
  readdirSync(ICON_DIR).map((file) => [
    file.replace(/\.png$/, ''),
    `data:image/png;base64,${readFileSync(join(ICON_DIR, file)).toString('base64')}`,
  ]),
);
const options = {
  siteName: 'logs.example.test',
  classIcons: icons,
  i18n: createI18n(() => ({ locale: 'en', messages: messagesFor('en') })),
};

let db: Database;

beforeEach(() => {
  db = openDatabase(':memory:');
});

function storedLog(fixture: string) {
  const logText = readFileSync(join(FIXTURES, `${fixture}.log`), 'utf8');
  const { id } = uploadMgeLog(db, { sourceId: fixture, logText, uploader: 'test' });
  return getLog(db, id)!;
}

function pngSize(png: Uint8Array): { width: number; height: number } {
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(png.buffer, png.byteOffset);
  // The IHDR chunk comes first: width and height after its length and type.
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe('renderPreviewImage', () => {
  it('draws a finished duel as a PNG of the preview size', async () => {
    const png = await renderPreviewImage(storedLog('1v1-soldier'), options);
    expect(pngSize(png!)).toEqual({ width: PREVIEW_IMAGE_WIDTH, height: PREVIEW_IMAGE_HEIGHT });
  });

  it('draws an aborted duel', async () => {
    const png = await renderPreviewImage(storedLog('1v1-aborted-disconnect'), options);
    expect(pngSize(png!).width).toBe(PREVIEW_IMAGE_WIDTH);
  });

  it('draws names in other scripts', async () => {
    const log = storedLog('1v1-soldier');
    log.parsedData.players[0]!.name = 'ナルト★うずまき';
    log.parsedData.players[1]!.name = '김철수 𝕯𝖊𝖒𝖔 Привет 🔥';
    const png = await renderPreviewImage(log, options);
    expect(pngSize(png!).width).toBe(PREVIEW_IMAGE_WIDTH);
  });

  it('has no image for a log without two sides', async () => {
    const log = { ...storedLog('1v1-soldier'), preview: null };
    expect(await renderPreviewImage(log, options)).toBeNull();
  });
});

describe('fallbackFonts', () => {
  const names = (languageCode: string, text: string) =>
    [...new Set(fallbackFonts(languageCode, text).map((font) => font.name.replace(/ [\w-]+$/, '')))];

  it('uses Inter for the characters it has', () => {
    expect(names('unknown', 'Привет')).toEqual(['Inter']);
  });

  it('loads every font whose subset claims a character', () => {
    // Noto Sans SC lists 김 in one of its subsets but has no glyph for it.
    expect(names('ko-KR', '김')).toEqual(['Noto Sans SC', 'Noto Sans KR']);
  });

  it('prefers the Japanese font for Japanese text and the Chinese one otherwise', () => {
    // satori uses the first font that has a character.
    expect(names('ja-JP', 'うずまき東京')[0]).toBe('Noto Sans JP');
    expect(names('zh-CN', '中文')[0]).toBe('Noto Sans SC');
  });

  it('finds the mathematical letters some names use', () => {
    expect(names('unknown', '𝕯')).toContain('Noto Sans Math');
  });
});

describe('cachedPreviewImage', () => {
  const PNG = new Uint8Array([1, 2, 3]);

  it('draws each image once', async () => {
    let renders = 0;
    const render = async () => {
      renders++;
      return PNG;
    };
    const [first, second] = await Promise.all([
      cachedPreviewImage('test once', render),
      cachedPreviewImage('test once', render),
    ]);
    expect(first).toBe(PNG);
    expect(second).toBe(PNG);
    expect(renders).toBe(1);
  });

  it('tries again after a failure', async () => {
    const failing = cachedPreviewImage('test retry', async () => {
      throw new Error('no fonts');
    });
    expect(failing).rejects.toThrow('no fonts');
    await failing.catch(() => undefined);
    expect(await cachedPreviewImage('test retry', async () => PNG)).toBe(PNG);
  });
});

describe('previewFontFiles', () => {
  it('lists font files that exist, for the Docker image', () => {
    const files = previewFontFiles();
    expect(files.length).toBeGreaterThan(100);
    expect(files.every((file) => existsSync(file))).toBe(true);
    expect(files.some((file) => file.endsWith('inter-latin-900-normal.woff'))).toBe(true);
  });
});
