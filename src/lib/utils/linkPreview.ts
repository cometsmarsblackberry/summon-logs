// The text that chat apps and social sites show when someone shares a log page:
// the result as the title, and what was played, where and how long as the
// description.
import { intlLocale, type I18n } from '#lib/i18n/index.js';
import type { MatchLogSummary, MatchPreviewSide } from '#lib/types/matchLog.js';
import { cleanArenaName } from './arenaNames.js';

export interface LinkPreview {
  /** The result, such as "A defeated B 20–14", or null for a log without two sides. */
  title: string | null;
  /** Format, game mode, map, arena, duration and date, e.g. "1v1 MGE · mge_… · Spire · 4m 11s · 4 Dec 2026". */
  description: string;
}

type PreviewLog = Pick<
  MatchLogSummary,
  'map' | 'arena' | 'gamemode' | 'format' | 'aborted' | 'durationSec' | 'startedAt' | 'uploadedAt' | 'preview'
>;

function names(side: MatchPreviewSide): string {
  return side.names.join(' & ');
}

function score(left: MatchPreviewSide, right: MatchPreviewSide): string {
  return `${left.score}–${right.score}`;
}

export function logLinkPreview(log: PreviewLog, i18n: I18n): LinkPreview {
  let title: string | null = null;
  if (log.preview) {
    const { winner, loser } = log.preview;
    // An aborted duel has no winner: its preview holds RED and BLU, as the page shows them.
    title = log.aborted
      ? `${names(winner)} ${score(winner, loser)} ${names(loser)}`
      : `${i18n.t('log.defeated', { winners: names(winner), losers: names(loser) })} ${score(winner, loser)}`;
  }

  const parts: string[] = [];
  if (log.aborted) parts.push(i18n.t('common.aborted'));
  parts.push(`${log.format} ${log.gamemode.toUpperCase()}`, ...matchDetails(log, i18n));
  return { title, description: parts.join(' · ') };
}

/** Map, arena, duration and date, as the description and the preview image show them. */
export function matchDetails(
  log: Pick<PreviewLog, 'map' | 'arena' | 'durationSec' | 'startedAt' | 'uploadedAt'>,
  i18n: I18n,
): string[] {
  const parts = [log.map];
  const arena = cleanArenaName(log.arena);
  if (arena) parts.push(arena);
  if (log.durationSec !== null) {
    parts.push(
      i18n.t('log.duration', {
        minutes: Math.floor(log.durationSec / 60),
        seconds: log.durationSec % 60,
      }),
    );
  }
  // Crawlers have no time zone, so the date is the UTC one.
  const date = new Date(log.startedAt ?? log.uploadedAt);
  if (!Number.isNaN(date.getTime())) {
    parts.push(
      new Intl.DateTimeFormat(intlLocale(i18n.locale), { dateStyle: 'medium', timeZone: 'UTC' }).format(date),
    );
  }
  return parts;
}
