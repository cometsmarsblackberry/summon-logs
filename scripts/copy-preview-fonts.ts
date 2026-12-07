// Copies the font files that the link preview image can use from
// node_modules/@fontsource to <directory>, laid out the same way, along with
// each font's licence. The Docker image takes them from there instead of all of
// Fontsource's packages, which hold every weight in two formats (over 200 MB).
//
//   bun scripts/copy-preview-fonts.ts <directory>
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import {
  FONT_ROOT,
  PREVIEW_FONT_FAMILIES,
  previewFontFiles,
} from '../src/lib/server/previewFonts.ts';

const destination = process.argv[2];
if (!destination) {
  console.error('Usage: bun scripts/copy-preview-fonts.ts <directory>');
  process.exit(1);
}

const files = [
  ...PREVIEW_FONT_FAMILIES.flatMap(({ package: name }) =>
    ['package.json', 'unicode.json', 'LICENSE'].map((file) => join(FONT_ROOT, name, file)),
  ),
  ...previewFontFiles(),
];
for (const file of files) {
  if (!existsSync(file)) throw new Error(`${file} is missing; run bun install`);
  const target = join(destination, relative(FONT_ROOT, file));
  mkdirSync(dirname(target), { recursive: true });
  cpSync(file, target);
}
console.log(`Copied ${files.length} files to ${destination}`);
