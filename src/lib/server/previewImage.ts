// The image shown in link previews of a log page: the score, the players and
// their classes, and the match details, laid out like the top of the log page
// in its dark colours. satori lays the card out and draws it as SVG, and resvg
// turns that into a PNG.
//
// The image is the same for every visitor, so a CDN can cache it: its text is
// in English, with the operator's English wording from STRINGS_DIR, like the
// link previews of crawlers, which send no language.
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import type { I18n } from '#lib/i18n/index.js';
import type { PlayerRecord, Team } from '#lib/types/matchLog.js';
import { matchDetails } from '#lib/utils/linkPreview.js';
import type { LogDetail } from './logs.js';
import { baseFonts, fallbackFonts, type PreviewFont } from './previewFonts.js';

export const PREVIEW_IMAGE_WIDTH = 1200;
export const PREVIEW_IMAGE_HEIGHT = 630;

// Tailwind's colours as the site's dark theme uses them, in sRGB.
const COLORS = {
  background: '#18181b', // zinc-900, --color-surface-card
  border: '#27272a', // zinc-800, --color-border-default
  heading: '#ffffff', // --color-text-heading
  label: '#d1d5dc', // gray-300, --color-text-label
  body: '#99a1af', // gray-400, --color-text-body
  muted: '#6a7282', // gray-500, --color-text-muted
  siteTitle: '#a1a1aa', // the header's site name
  red: '#fb2c36', // red-500, --color-danger-500
  blue: '#2b7fff', // blue-500, --color-info-500
};

const BADGES = {
  purple: { color: '#c27aff', fill: 'rgba(173, 70, 255, 0.2)', border: 'rgba(173, 70, 255, 0.3)' },
  blue: { color: '#51a2ff', fill: 'rgba(43, 127, 255, 0.2)', border: 'rgba(43, 127, 255, 0.3)' },
  red: { color: '#ff6467', fill: 'rgba(251, 44, 54, 0.2)', border: 'rgba(251, 44, 54, 0.3)' },
};

/** Class icons by class name, as data: URLs. */
export type ClassIcons = Record<string, string>;

export interface PreviewImageOptions {
  siteName: string;
  /** Icons by class name, as the game logs them, such as "soldier". */
  classIcons: ClassIcons;
  /** English, with the operator's wording. */
  i18n: I18n;
}

type PreviewLog = Pick<
  LogDetail,
  | 'map'
  | 'arena'
  | 'gamemode'
  | 'format'
  | 'aborted'
  | 'durationSec'
  | 'startedAt'
  | 'uploadedAt'
  | 'preview'
  | 'parsedData'
>;

interface Side {
  players: PlayerRecord[];
  score: number;
  team: Team;
  /** The side that won, or either side of an aborted duel. */
  highlighted: boolean;
}

// The two sides as the log page shows them: the winner on the left, or RED on
// the left when the duel was aborted.
function sides(log: PreviewLog): [Side, Side] | null {
  if (!log.preview) return null;
  const { winner, loser } = log.preview;
  const players = log.parsedData.players;
  const left = players.filter((p) => (log.aborted ? p.team === 'Red' : p.won));
  const right = players.filter((p) => (log.aborted ? p.team === 'Blue' : !p.won));
  if (left.length === 0 || right.length === 0) return null;
  return [
    { players: left, score: winner.score, team: winner.team, highlighted: true },
    { players: right, score: loser.score, team: loser.team, highlighted: log.aborted },
  ];
}

// Elements in the shape satori takes, which is React's.
interface SatoriElement {
  type: string;
  props: Record<string, unknown> & { children?: Child | Child[] };
}
type Child = SatoriElement | string | null;
type Style = Record<string, string | number>;

function div(style: Style, ...children: Child[]): SatoriElement {
  return { type: 'div', props: { style: { display: 'flex', ...style }, children } };
}

function teamColor(team: Team, highlighted: boolean): string {
  const color = team === 'Red' ? COLORS.red : COLORS.blue;
  // As on the page, the losing side's shadow is the team colour at 35%.
  return highlighted ? color : `${color}59`;
}

function badge(text: string, colors: (typeof BADGES)[keyof typeof BADGES]): SatoriElement {
  return div(
    {
      alignItems: 'center',
      padding: '6px 20px',
      borderRadius: 999,
      border: `2px solid ${colors.border}`,
      backgroundColor: colors.fill,
      color: colors.color,
      fontSize: 26,
      fontWeight: 600,
    },
    text,
  );
}

// Roughly how wide a name is, in ems of its font size. Wide characters, such as
// Chinese, Japanese and Korean ones, symbols and emoji, take about a full em;
// Latin letters in Inter Bold about two thirds of one.
const WIDE_CHAR =
  /[\u1100-\u115f\u2190-\u2bff\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]|[\u{1d400}-\u{1d7ff}]|\p{Extended_Pictographic}/u;

function nameWidthInEms(name: string): number {
  let ems = 0;
  for (const char of name) ems += char === ' ' ? 0.3 : WIDE_CHAR.test(char) ? 1 : 0.64;
  // Leave a little room for the estimate being off.
  return ems * 1.08;
}

const PADDING_X = 64;
const COLUMN_GAP = 64;
const COLUMN_WIDTH = (PREVIEW_IMAGE_WIDTH - 2 * PADDING_X - COLUMN_GAP) / 2;
const ICON_GAP = 18;

// As on the page, long names get a smaller font. A name too long even for the
// smallest size is cut off with an ellipsis.
function nameFontSize(name: string, rows: number, iconsWidth: number): number {
  const largest = rows > 1 ? 52 : 64;
  const smallest = 36;
  // The team-coloured shadow needs a few pixels to the right of the name.
  const room = COLUMN_WIDTH - iconsWidth - 6;
  return Math.max(smallest, Math.min(largest, Math.floor(room / Math.max(nameWidthInEms(name), 1))));
}

const MAX_ICONS = 3;

function playerRow(player: PlayerRecord, side: Side, align: 'left' | 'right', rows: number, icons: ClassIcons): SatoriElement {
  const iconSize = rows > 1 ? 48 : 60;
  const classes = (player.classes?.length ? player.classes : [player.startClass])
    .map((cls) => icons[cls.toLowerCase()])
    .filter((icon): icon is string => Boolean(icon))
    .slice(0, MAX_ICONS);
  const fontSize = nameFontSize(player.name, rows, classes.length * (iconSize + ICON_GAP));
  const shadow = Math.round(fontSize * (side.highlighted ? 0.08 : 0.045));
  const iconElements = classes.map(
    (src): SatoriElement => ({
      type: 'img',
      props: {
        src,
        width: iconSize,
        height: iconSize,
        style: { flexShrink: 0, opacity: side.highlighted ? 1 : 0.8 },
      },
    }),
  );
  const name = div(
    {
      // Long names are cut off with an ellipsis instead of pushing the icons out.
      display: 'block',
      minWidth: 0,
      flexShrink: 1,
      overflow: 'hidden',
      whiteSpace: 'nowrap',
      textOverflow: 'ellipsis',
      paddingBottom: shadow,
      paddingRight: shadow,
      fontSize,
      fontWeight: 700,
      lineHeight: 1.25,
      color: side.highlighted ? COLORS.heading : COLORS.label,
      textShadow: `${shadow}px ${shadow}px 0 ${teamColor(side.team, side.highlighted)}`,
    },
    player.name,
  );
  return div(
    {
      alignItems: 'center',
      gap: ICON_GAP,
      justifyContent: align === 'right' ? 'flex-end' : 'flex-start',
      width: '100%',
    },
    ...(align === 'right' ? [...iconElements, name] : [name, ...iconElements]),
  );
}

function playerColumn(side: Side, align: 'left' | 'right', icons: ClassIcons): SatoriElement {
  return div(
    {
      flex: 1,
      minWidth: 0,
      flexDirection: 'column',
      gap: 8,
      alignItems: align === 'right' ? 'flex-end' : 'flex-start',
    },
    ...side.players.map((player) => playerRow(player, side, align, side.players.length, icons)),
  );
}

function score(side: Side, align: 'left' | 'right'): SatoriElement {
  const shadow = side.highlighted ? 12 : 8;
  return div(
    { flex: 1, justifyContent: align === 'right' ? 'flex-end' : 'flex-start' },
    div(
      {
        fontSize: 190,
        fontWeight: 900,
        lineHeight: 1,
        letterSpacing: '-0.02em',
        color: side.highlighted ? COLORS.heading : COLORS.label,
        textShadow: `${shadow}px ${shadow}px 0 ${teamColor(side.team, side.highlighted)}`,
        paddingRight: shadow,
      },
      String(side.score),
    ),
  );
}

function card(log: PreviewLog, [left, right]: [Side, Side], options: PreviewImageOptions): SatoriElement {
  const { i18n } = options;
  return div(
    {
      width: PREVIEW_IMAGE_WIDTH,
      height: PREVIEW_IMAGE_HEIGHT,
      boxSizing: 'border-box',
      flexDirection: 'column',
      padding: `52px ${PADDING_X}px 44px`,
      backgroundColor: COLORS.background,
      fontFamily: 'Inter',
      color: COLORS.body,
    },
    // Format and game mode, and the site's name.
    div(
      { alignItems: 'center', gap: 20 },
      badge(log.format.toUpperCase(), log.format === '1v1' ? BADGES.purple : BADGES.blue),
      div(
        { fontSize: 26, fontWeight: 600, letterSpacing: '0.2em', color: COLORS.muted },
        log.gamemode.toUpperCase(),
      ),
      log.aborted ? badge(i18n.t('common.aborted'), BADGES.red) : null,
      div(
        { marginLeft: 'auto', fontSize: 34, fontWeight: 600, color: COLORS.siteTitle },
        options.siteName,
      ),
    ),
    // The score above the two sides, as on the page.
    div(
      { flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 28 },
      div(
        { alignItems: 'center', gap: 48 },
        score(left, 'right'),
        div({ width: 64, height: 10, borderRadius: 5, backgroundColor: COLORS.muted }),
        score(right, 'left'),
      ),
      div(
        { gap: COLUMN_GAP, alignItems: 'flex-start' },
        playerColumn(left, 'right', options.classIcons),
        playerColumn(right, 'left', options.classIcons),
      ),
    ),
    // Map, arena, duration and date.
    div(
      {
        paddingTop: 26,
        borderTop: `2px solid ${COLORS.border}`,
        fontSize: 30,
        fontWeight: 600,
        color: COLORS.body,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
      },
      matchDetails(log, i18n).join('  ·  '),
    ),
  );
}

// satori keeps what it learns about a list of fonts, so the same list is passed each time.
let fonts: PreviewFont[] | undefined;

/** The preview image of a log as a PNG, or null for a log without two sides to show. */
export async function renderPreviewImage(
  log: PreviewLog,
  options: PreviewImageOptions,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const logSides = sides(log);
  if (!logSides) return null;

  fonts ??= baseFonts();
  const svg = await satori(card(log, logSides, options), {
    width: PREVIEW_IMAGE_WIDTH,
    height: PREVIEW_IMAGE_HEIGHT,
    fonts,
    loadAdditionalAsset: async (languageCode, text) => fallbackFonts(languageCode, text),
  });
  const png = new Resvg(svg, { font: { loadSystemFonts: false } }).render().asPng();
  return new Uint8Array(png);
}

// Rendered images of recently shared logs. A log doesn't change once stored,
// and a CDN in front of the site keeps the image too, so few are drawn twice.
const CACHE_SIZE = 100;
const cache = new Map<string, Promise<Uint8Array<ArrayBuffer> | null>>();
let queue: Promise<unknown> = Promise.resolve();

/**
 * The image under `key`, drawn by `render` if it isn't cached. Images are drawn
 * one at a time, so many requests for different logs wait their turn instead
 * of all holding their work in memory at once.
 */
export function cachedPreviewImage(
  key: string,
  render: () => Promise<Uint8Array<ArrayBuffer> | null>,
): Promise<Uint8Array<ArrayBuffer> | null> {
  let image = cache.get(key);
  if (image) {
    // Move it to the end, so the least recently used image goes first.
    cache.delete(key);
    cache.set(key, image);
    return image;
  }

  image = queue.then(render);
  queue = image.catch(() => undefined);
  cache.set(key, image);
  // A failed render is tried again on the next request.
  image.catch(() => cache.delete(key));
  for (const oldest of cache.keys()) {
    if (cache.size <= CACHE_SIZE) break;
    cache.delete(oldest);
  }
  return image;
}
