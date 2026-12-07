// Fonts for the link preview image. satori draws text as outlines, so it needs
// the font files themselves; they come from Fontsource packages. Inter's Latin
// characters are always loaded. Everything else, such as Cyrillic, Japanese,
// Korean, Chinese, Thai, symbols and emoji in player names, is loaded the first
// time a name needs it, one Fontsource subset (a few dozen KB) at a time.
//
// The files are read from node_modules/@fontsource under the working directory,
// like the site's other default paths. The Docker image holds only the files
// listed here; see scripts/copy-preview-fonts.ts.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const FONT_ROOT = join('node_modules', '@fontsource');

export type FontWeight = 400 | 600 | 700 | 900;

/** A font as satori takes it. */
export interface PreviewFont {
  name: string;
  data: Buffer;
  weight: FontWeight;
  style: 'normal';
}

interface FontFamily {
  /** The Fontsource package, without the @fontsource/ scope. */
  package: string;
  name: string;
  weights: FontWeight[];
  /** The characters to use the font for, when its unicode.json doesn't say. */
  unicodeRange?: string;
}

/**
 * Every font the image can use. Characters are looked up in this order, so a
 * character two families have is drawn with the earlier one, except that
 * Chinese characters outside Japanese text use Noto Sans SC; see fallbackFonts.
 */
export const PREVIEW_FONT_FAMILIES: FontFamily[] = [
  // The site's own font: the site name, scores and details, and most names.
  { package: 'inter', name: 'Inter', weights: [600, 700, 900] },
  // Fallbacks for player names, which are bold.
  { package: 'noto-sans-jp', name: 'Noto Sans JP', weights: [700] },
  { package: 'noto-sans-sc', name: 'Noto Sans SC', weights: [700] },
  { package: 'noto-sans-kr', name: 'Noto Sans KR', weights: [700] },
  { package: 'noto-sans-thai', name: 'Noto Sans Thai', weights: [700] },
  { package: 'noto-sans-symbols', name: 'Noto Sans Symbols', weights: [700] },
  // Fontsource lists only Latin for Noto Sans Math, but its one file is the
  // whole font. It is here for the bold, script and double-struck letters of
  // the Mathematical Alphanumeric Symbols, such as 𝕯, that some names use.
  { package: 'noto-sans-math', name: 'Noto Sans Math', weights: [400], unicodeRange: 'U+1D400-1D7FF' },
  { package: 'noto-sans-symbols-2', name: 'Noto Sans Symbols 2', weights: [400] },
  { package: 'noto-emoji', name: 'Noto Emoji', weights: [700] },
];

interface Subset {
  family: FontFamily;
  /** The subset's part of the file names: "latin", or "12" for the subset Fontsource calls "[12]". */
  fileId: string;
  ranges: Array<[number, number]>;
}

function parseRanges(unicodeRange: string): Array<[number, number]> {
  return unicodeRange.split(',').map((part) => {
    const [start, end = start] = part.trim().replace(/^U\+/i, '').split('-');
    return [parseInt(start, 16), parseInt(end, 16)];
  });
}

let subsets: Subset[] | undefined;

function allSubsets(): Subset[] {
  subsets ??= PREVIEW_FONT_FAMILIES.flatMap((family) => {
    const unicode = JSON.parse(
      readFileSync(join(FONT_ROOT, family.package, 'unicode.json'), 'utf8'),
    ) as Record<string, string>;
    return Object.entries(unicode).map(([key, range]) => ({
      family,
      fileId: key.replace(/^\[(\d+)\]$/, '$1'),
      ranges: parseRanges(family.unicodeRange ?? range),
    }));
  });
  return subsets;
}

/** The path of one subset's file, relative to the working directory. */
export function fontFilePath(familyPackage: string, fileId: string, weight: FontWeight): string {
  return join(FONT_ROOT, familyPackage, 'files', `${familyPackage}-${fileId}-${weight}-normal.woff`);
}

/** Every file the image may load, for copying into the Docker image. */
export function previewFontFiles(): string[] {
  return allSubsets().flatMap(({ family, fileId }) =>
    family.weights
      .map((weight) => fontFilePath(family.package, fileId, weight))
      .filter((path) => existsSync(path)),
  );
}

// Font files read so far. They are kept for as long as the site runs: all of
// them together are about 15 MB, and most are never needed.
const loaded = new Map<string, PreviewFont[]>();

function subsetFonts(subset: Subset): PreviewFont[] {
  const cacheKey = `${subset.family.package}/${subset.fileId}`;
  let fonts = loaded.get(cacheKey);
  if (!fonts) {
    fonts = subset.family.weights.flatMap((weight) => {
      const path = fontFilePath(subset.family.package, subset.fileId, weight);
      if (!existsSync(path)) return [];
      // satori keeps one font per name, weight and style, so each subset needs a name of its own.
      const name = subset.family.package === 'inter' && subset.fileId === 'latin'
        ? subset.family.name
        : `${subset.family.name} ${subset.fileId}`;
      return [{ name, data: readFileSync(path), weight, style: 'normal' as const }];
    });
    loaded.set(cacheKey, fonts);
  }
  return fonts;
}

function covers(subset: Subset, codePoint: number): boolean {
  return subset.ranges.some(([start, end]) => codePoint >= start && codePoint <= end);
}

/** The fonts satori always has: Inter for Latin text. */
export function baseFonts(): PreviewFont[] {
  return allSubsets()
    .filter((subset) => subset.family.package === 'inter' && subset.fileId === 'latin')
    .flatMap(subsetFonts);
}

const KANA = /[぀-ヿㇰ-ㇿｦ-ﾟ]/u;

/**
 * The fonts for characters of `text` that the base fonts lack. Called by satori
 * with a run of such characters and the language it guessed for them.
 */
export function fallbackFonts(languageCode: string, text: string): PreviewFont[] {
  // Chinese and Japanese share characters. Draw them in the Japanese style
  // when satori thinks the text is Japanese or it contains kana, else Chinese.
  const japanese = languageCode === 'ja-JP' || KANA.test(text);
  const order = allSubsets()
    .map((subset, index) => ({ subset, index }))
    .sort((a, b) => rank(a.subset, japanese) - rank(b.subset, japanese) || a.index - b.index)
    .map(({ subset }) => subset);

  const chosen = new Set<Subset>();
  for (const char of text) {
    const codePoint = char.codePointAt(0)!;
    // Spaces, joiners and variation selectors don't need a font of their own.
    if (codePoint <= 0x20 || codePoint === 0x200d || (codePoint >= 0xfe00 && codePoint <= 0xfe0f)) continue;
    // A subset's range can include characters its font lacks, such as some
    // Hangul in Noto Sans SC, so every subset that claims the character is
    // loaded, and satori draws it with the first that has it. Inter's ranges
    // are exact, so a character Inter has needs no other font.
    const candidates = order.filter((subset) => covers(subset, codePoint));
    const inter = candidates.filter((subset) => subset.family.package === 'inter');
    for (const subset of inter.length > 0 ? inter : candidates) chosen.add(subset);
  }
  return order.filter((subset) => chosen.has(subset)).flatMap(subsetFonts);
}

// Noto Sans JP comes before Noto Sans SC in the list; for text that isn't
// Japanese, the Chinese font goes first instead.
function rank(subset: Subset, japanese: boolean): number {
  return !japanese && subset.family.package === 'noto-sans-jp' ? 1 : 0;
}
