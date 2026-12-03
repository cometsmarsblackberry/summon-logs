// Logs here are public, so player IP addresses and in-game chat are taken out
// of a log before it is parsed or stored.

// TF2 logs a player's IP address when they connect:
//   L 11/27/2026 - 20:15:03: "Name<2><[U:1:123]><>" connected, address "203.0.113.9:27005"
// The line carries the player's SteamID, so an arena-aware collector such as
// mge_logs can route it into a match log. Bots and SourceTV log "none".
const CONNECT_ADDRESS_RE = /( connected, address ")([^"]*)("\r?)$/;

// Chat lines carry the speaker's SteamID as well, so mge_logs routes a duel
// player's chat into the duel's log:
//   L 11/27/2026 - 20:15:09: "Name<2><[U:1:123]><Red>" say "gg"
// The pattern is matched anywhere in a line rather than only after the first
// player, so a name made to look like the end of a player block cannot keep a
// chat line in. At worst such a name drops other lines it appears in.
const CHAT_RE = /<\d+><[^<>]*><[^<>]*>" say(?:_team)? "/;

export function redactAddresses(log: string): string {
  if (!log.includes(' connected, address "')) return log;
  return log
    .split('\n')
    .map((line) =>
      line.replace(CONNECT_ADDRESS_RE, (match, before: string, address: string, after: string) =>
        address === '' || address === 'none' ? match : `${before}redacted${after}`,
      ),
    )
    .join('\n');
}

/** Drops every `say` and `say_team` line, whatever the speaker's team. */
export function removeChat(log: string): string {
  if (!log.includes('" say')) return log;
  return log
    .split('\n')
    .filter((line) => !CHAT_RE.test(line))
    .join('\n');
}

/** Everything that is taken out of a log before it is parsed or stored. */
export function redactLog(log: string): string {
  return removeChat(redactAddresses(log));
}
