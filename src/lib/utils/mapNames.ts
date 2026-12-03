// MGE map files are named like "mge_triumph_beta7_rc1": a prefix, the map's own
// name, then version tags. friendlyMapName keeps only the name ("Triumph") for
// places that are short on room; show the full file name next to it, e.g. as a
// tooltip. Names that don't start with "mge_" are returned unchanged.

// A trailing part that only marks a version or build: v8, b5, beta4b, rc1,
// final4, fix2, a bare number, and so on.
const VERSION_TAG =
  /^(?:(?:v|a|b|rc)\d+[a-z]?|(?:alpha|beta|final|fix)\d*[a-z]?|fixed|\d+[a-z]?)$/i;

export function friendlyMapName(map: string): string {
  const match = /^mge_(.+)$/i.exec(map);
  if (!match) return map;

  const parts = match[1].split('_').filter(Boolean);
  // The first part is the map's name, so it stays even if it looks like a tag.
  while (parts.length > 1 && VERSION_TAG.test(parts[parts.length - 1])) parts.pop();
  if (parts.length === 0) return map;

  return parts.map((part) => part[0].toUpperCase() + part.slice(1)).join(' ');
}
