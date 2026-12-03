// Copied from mge.tf (https://github.com/mgetf/website-next), src/lib/utils/arenaNames.ts at commit a2561bf,
// unchanged apart from this notice. Copyright (C) 2026 mge.tf contributors.
// Licensed under AGPL-3.0-or-later; see LICENSE.
// Cleans up MGE arena display names.
// Strips bracket-suffixed metadata like "[AC]" / "[1v1 MGE]" and the trailing
// variant number on names such as "Badlands Middle 4" → "Badlands Middle".

export function cleanArenaName(arena: string | null | undefined): string | null {
  if (!arena) return null;
  const cleaned = arena
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s+\d+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}
