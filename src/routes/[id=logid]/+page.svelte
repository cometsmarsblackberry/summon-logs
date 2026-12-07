<!--
Adapted from mge.tf (https://github.com/mgetf/website-next),
src/routes/logs/[id]/+page.svelte at commit a2561bf.
Copyright (C) 2026 mge.tf contributors. Modified for summon-logs on 2026-11-27:
- player names link to the player's logs on this site;
- rating changes are not shown, because MGEMod ratings are kept per server;
- the page title and raw log link point at this site;
- long player names are cut off, with the full name on hover, instead of widening
  the page, and the score sits on its own row above the names.
Modified on 2026-12-01: text, numbers and durations are shown in the reader's
language.
Modified on 2026-12-04: every class a player used is shown, and class changes
during the duel are listed with the points they gave away.
Modified on 2026-12-05: Match Flow tooltips and class changes show elapsed
match time, and class changes show the previous class when known; the dash
between the scores and between the compared stats stays centered when the two
values differ in width.
Modified on 2026-12-06: the compared stats include airshots, with a dash and
no bar for a side that used no weapon able to score one.
Modified on 2026-12-07: the page has the log-page class, and the Kill Events and
Chat Log sections the log-section class, which themes can style.
Modified on 2026-12-08: link previews show the result and score.
Licensed under AGPL-3.0-or-later; see LICENSE.
-->
<script lang="ts">
  import Card from '#lib/components/ui/Card.svelte';
  import Badge from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import DateTime from '#lib/components/ui/DateTime.svelte';
  import DataTable, { type Column } from '#lib/components/ui/DataTable.svelte';
  import { formatWeaponName } from '#lib/utils/weaponNames.js';
  import { classIcon } from '#lib/utils/classIcons.js';
  import { cleanArenaName } from '#lib/utils/arenaNames.js';
  import { sideAirshots, type SideAirshots } from '#lib/utils/airshots.js';
  import type {
    ParsedMatch,
    KillEvent,
    ClassChangeEvent,
    PlayerRecord,
  } from '#lib/types/matchLog.js';
  import { getI18n } from '#lib/i18n/context.js';

  interface PageLog {
    id: number;
    hostname: string | null;
    map: string;
    arena: string | null;
    gamemode: string;
    format: string;
    aborted: boolean;
    durationSec: number | null;
    startedAt: string | null;
    endedAt: string | null;
    uploadedAt: string;
    rawLogUrl: string | null;
    parsedData: ParsedMatch;
  }

  let {
    data,
  }: {
    data: {
      log: PageLog;
      profileSteamIds: Record<string, string>;
      siteName: string;
      previewTitle: string | null;
    };
  } = $props();
  const i18n = getI18n();

  function playerLink(steamId3: string): string | null {
    const steamId64 = data.profileSteamIds[steamId3];
    return steamId64 ? `/?player=${steamId64}` : null;
  }

  let killEventsPage = $state(1);
  const KILLS_PER_PAGE = 25;

  const log = $derived(data.log);
  const players = $derived(log.parsedData.players);

  const killEvents = $derived(
    log.parsedData.events.filter((e): e is KillEvent => e.type === 'kill'),
  );
  const classChanges = $derived.by(() => {
    const classByPlayer = new Map(players.map(({ steamId, startClass }) => [steamId, startClass]));
    const changes = log.parsedData.events.filter(
      (event): event is ClassChangeEvent => event.type === 'class_change',
    );

    // Stored events have the new class. Replay them in log order to recover the previous one.
    return changes.map((change) => {
      const previousClass = classByPlayer.get(change.steamId);
      classByPlayer.set(change.steamId, change.class);
      return { change, previousClass };
    });
  });
  const killEventsTotalPages = $derived(Math.ceil(killEvents.length / KILLS_PER_PAGE));
  const pagedKillEvents = $derived(
    killEvents.slice((killEventsPage - 1) * KILLS_PER_PAGE, killEventsPage * KILLS_PER_PAGE),
  );

  // Team aggregation — works for both 1v1 and 2v2
  const winningPlayers = $derived(players.filter((p) => p.won));
  const losingPlayers = $derived(players.filter((p) => !p.won));
  const winnerScore = $derived(
    winningPlayers.length > 0 ? Math.max(...winningPlayers.map((p) => p.score)) : 0,
  );
  const loserScore = $derived(
    losingPlayers.length > 0 ? Math.max(...losingPlayers.map((p) => p.score)) : 0,
  );
  const winnerTeam = $derived(winningPlayers[0]?.team ?? null);
  const loserTeam = $derived(losingPlayers[0]?.team ?? null);
  const winnerNames = $derived(winningPlayers.map((p) => p.name).join(' & '));
  const loserNames = $derived(losingPlayers.map((p) => p.name).join(' & '));

  const redPlayers = $derived(players.filter((p) => p.team === 'Red'));
  const bluPlayers = $derived(players.filter((p) => p.team === 'Blue'));
  const redScore = $derived(
    redPlayers.length > 0 ? Math.max(...redPlayers.map((p) => p.score)) : 0,
  );
  const bluScore = $derived(
    bluPlayers.length > 0 ? Math.max(...bluPlayers.map((p) => p.score)) : 0,
  );

  const hasWinnerAndLoser = $derived(winningPlayers.length > 0 && losingPlayers.length > 0);
  const useTeamLayout = $derived(log.aborted || !hasWinnerAndLoser);
  const leftPlayers = $derived(useTeamLayout ? redPlayers : winningPlayers);
  const rightPlayers = $derived(useTeamLayout ? bluPlayers : losingPlayers);
  const leftScore = $derived(useTeamLayout ? redScore : winnerScore);
  const rightScore = $derived(useTeamLayout ? bluScore : loserScore);
  const leftTeam = $derived(useTeamLayout ? 'Red' : winnerTeam);
  const rightTeam = $derived(useTeamLayout ? 'Blue' : loserTeam);

  const showHero = $derived(leftPlayers.length > 0 || rightPlayers.length > 0);
  const pageTitle = $derived(
    `${showHero && !log.aborted && hasWinnerAndLoser
      ? i18n.t('log.defeated', { winners: winnerNames, losers: loserNames })
      : (log.hostname ?? i18n.t('log.match_log'))} — ${data.siteName}`,
  );
  const isOneVsOne = $derived(log.format === '1v1' && players.length === 2);

  // Team-aggregated stats for the head-to-head comparison strip.
  // 1v1: just the player's own stats. 2v2: damage summed, dpm averaged, accuracy weighted by shots fired,
  // airshots summed.
  type SideStats = {
    damage: number;
    dpm: number;
    accuracy: number | null;
    airshots: SideAirshots;
  };
  function aggregateStats(side: PlayerRecord[]): SideStats {
    const damage = side.reduce((acc, p) => acc + p.stats.damageDone, 0);
    const dpms = side.map((p) => p.stats.dpm).filter((d) => d > 0);
    const dpm = dpms.length > 0 ? dpms.reduce((a, b) => a + b, 0) / dpms.length : 0;
    const shotsFired = side.reduce((acc, p) => acc + p.stats.shotsFired, 0);
    const shotsHit = side.reduce((acc, p) => acc + p.stats.shotsHit, 0);
    const accuracy = shotsFired > 0 ? (shotsHit / shotsFired) * 100 : null;
    return { damage, dpm, accuracy, airshots: sideAirshots(side) };
  }

  const winnerStats = $derived(aggregateStats(winningPlayers));
  const loserStats = $derived(aggregateStats(losingPlayers));

  const showComparison = $derived(
    showHero &&
      !log.aborted &&
      hasWinnerAndLoser &&
      (winnerStats.damage > 0 ||
        loserStats.damage > 0 ||
        winnerStats.accuracy !== null ||
        loserStats.accuracy !== null),
  );

  // Static bar color classes — Tailwind v4 cannot interpolate dynamic class names.
  const winnerBarClass = $derived(winnerTeam === 'Red' ? 'bg-danger-500' : 'bg-info-500');
  const loserBarClass = $derived(loserTeam === 'Red' ? 'bg-danger-500' : 'bg-info-500');

  function formatTimestamp(iso: string): string {
    return new Date(iso).toISOString().slice(11, 19);
  }

  function formatDuration(sec: number | null): string {
    if (sec === null) return '—';
    return i18n.t('log.duration', { minutes: Math.floor(sec / 60), seconds: sec % 60 });
  }

  // Step the player-name font size down for long names so they never overflow the hero column.
  function nameFontClass(name: string): string {
    const len = name.length;
    if (len <= 10) return 'text-base sm:text-2xl md:text-4xl';
    if (len <= 16) return 'text-base sm:text-xl md:text-3xl';
    if (len <= 22) return 'text-sm sm:text-lg md:text-2xl';
    return 'text-sm sm:text-base md:text-xl';
  }

  // Solid (non-blurred) offset shadow tinted by team. Color identity moves from a chip into the type itself.
  // Emphasis is conditional: bold for the highlighted side, muted for the greyed-out side, so the shadow
  // never overpowers the text it sits behind.
  function teamShadow(
    team: 'Red' | 'Blue' | null,
    scale: 'name' | 'score',
    emphasis: 'bold' | 'muted',
  ): string {
    if (!team) return '';
    const baseColor = team === 'Red' ? 'var(--color-danger-500)' : 'var(--color-info-500)';
    const color =
      emphasis === 'muted' ? `color-mix(in srgb, ${baseColor} 35%, transparent)` : baseColor;
    const offset =
      scale === 'score'
        ? emphasis === 'muted'
          ? '0.3rem'
          : '0.5rem'
        : emphasis === 'muted'
          ? '0.1rem'
          : '0.18rem';
    return `text-shadow: ${offset} ${offset} 0 ${color};`;
  }

  function getPlayerName(steamId: string): string {
    return players.find((p) => p.steamId === steamId)?.name ?? steamId;
  }

  function getPlayerTeam(steamId: string): 'Red' | 'Blue' | null {
    return players.find((p) => p.steamId === steamId)?.team ?? null;
  }

  function opponentNames(steamId: string): string {
    const team = getPlayerTeam(steamId);
    return players
      .filter((p) => p.team !== team)
      .map((p) => p.name)
      .join(' & ');
  }

  // Logs stored before class lists were recorded have only the starting class.
  function playerClasses(player: PlayerRecord): string[] {
    return player.classes?.length ? player.classes : [player.startClass];
  }

  function formatAccuracy(acc: number | null): string {
    if (acc === null) return '—';
    return i18n.percent(acc);
  }

  function formatAirshots(side: SideAirshots): string {
    return side.possible ? i18n.number(side.count) : '—';
  }

  function weaponAccuracy(shotsFired: number, shotsHit: number): string {
    if (shotsFired === 0) return '—';
    return i18n.percent((shotsHit / shotsFired) * 100);
  }

  // 'world' is not a weapon: the victim died to fall or map damage, and the kill
  // went to the player who last hurt them.
  function weaponName(rawName: string): string {
    return rawName === 'world' ? i18n.t('log.finished_off') : formatWeaponName(rawName);
  }

  type WeaponEntry = [string, PlayerRecord['stats']['weaponBreakdown'][string]];

  function filteredWeapons(player: PlayerRecord): WeaponEntry[] {
    // 'world' is environmental damage / suicides — not a real weapon, drop it.
    // Sort by damage desc so the most impactful weapon leads.
    return Object.entries(player.stats.weaponBreakdown)
      .filter(([weapon, w]) => weapon !== 'world' && (w.kills > 0 || w.damage > 0))
      .sort(([, a], [, b]) => b.damage - a.damage);
  }

  function weaponKillsPct(player: PlayerRecord, w: WeaponEntry[1]): number | null {
    if (player.stats.kills === 0) return null;
    return Math.round((w.kills / player.stats.kills) * 100);
  }

  function weaponDamagePct(player: PlayerRecord, w: WeaponEntry[1]): number | null {
    if (player.stats.damageDone === 0) return null;
    return Math.round((w.damage / player.stats.damageDone) * 100);
  }

  const winnerWeaponPlayers = $derived(leftPlayers.filter((p) => filteredWeapons(p).length > 0));
  const loserWeaponPlayers = $derived(rightPlayers.filter((p) => filteredWeapons(p).length > 0));

  const cleanedArena = $derived(cleanArenaName(log.arena));

  // Match Flow timeline — every kill becomes a colored segment in chronological order.
  type FlowSegment = {
    team: 'Red' | 'Blue' | null;
    timestamp: string;
    attacker: string;
    victim: string;
    weapon: string;
  };
  const flowSegments = $derived<FlowSegment[]>(
    killEvents.map((k) => ({
      team: getPlayerTeam(k.attackerSteamId),
      timestamp: k.timestamp,
      attacker: getPlayerName(k.attackerSteamId),
      victim: getPlayerName(k.victimSteamId),
      weapon: k.weapon,
    })),
  );

  const matchStartedAtMs = $derived(Date.parse(log.startedAt ?? log.parsedData.meta.startedAt));

  function formatElapsedMatchTime(timestamp: string): string | null {
    const elapsedSeconds = Math.floor((Date.parse(timestamp) - matchStartedAtMs) / 1000);
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return null;

    const minutes = i18n.number(Math.floor(elapsedSeconds / 60), { useGrouping: false });
    const seconds = i18n.number(elapsedSeconds % 60, { minimumIntegerDigits: 2 });
    return `${minutes}:${seconds}`;
  }

  function matchFlowTooltip(segment: FlowSegment): string {
    const elapsed = formatElapsedMatchTime(segment.timestamp);
    const kill = `${segment.attacker} → ${segment.victim} (${weaponName(segment.weapon)})`;
    return elapsed === null ? kill : `${elapsed} — ${kill}`;
  }

  const killColumns: Column[] = $derived([
    { key: 'time', label: i18n.t('log.col_time'), width: '90px' },
    { key: 'killer', label: i18n.t('log.col_killer') },
    { key: 'victim', label: i18n.t('log.col_victim') },
    { key: 'weapon', label: i18n.t('log.col_weapon') },
    { key: 'flags', label: i18n.t('log.col_flags'), align: 'center', width: '90px' },
  ]);
</script>

<svelte:head>
  <title>{pageTitle}</title>
  <!-- Previews show the site name on their own, so the title is only the result. -->
  <meta property="og:title" content={data.previewTitle ?? pageTitle} />
  <meta name="twitter:title" content={data.previewTitle ?? pageTitle} />
</svelte:head>

{#snippet classIcons(player: PlayerRecord, iconClass: string)}
  {#each playerClasses(player) as cls (cls)}
    {@const icon = classIcon(cls)}
    {#if icon}
      <img src={icon} alt={cls} title={cls} class="w-6 h-6 sm:w-7 sm:h-7 md:w-9 md:h-9 shrink-0 {iconClass}" />
    {/if}
  {/each}
{/snippet}

<div class="log-page max-w-4xl mx-auto px-4 py-8 space-y-8">
  <!-- Match result hero — the headline of the page -->
  <Card padding="lg">
    <div class="@container space-y-8">
      {#snippet matchLabels()}
        <Badge color={log.format === '1v1' ? 'purple' : 'blue'} size="md">
          {log.format.toUpperCase()}
        </Badge>
        <span class="text-xs uppercase tracking-[0.2em] text-text-muted font-semibold wrap-anywhere">
          {log.gamemode}
        </span>
        {#if log.aborted}
          <Badge color="red" size="md">{i18n.t('common.aborted')}</Badge>
        {/if}
      {/snippet}

      {#if showHero}
        <!-- The score sits above both player columns so long names have room. -->
        <div
          class="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-6 md:gap-10 items-center min-h-[8rem]"
        >
          <!-- Winner side: right-aligned, content pulls toward center -->
          <div class="space-y-3 text-right min-w-0">
            <div class="space-y-1">
              {#each leftPlayers as player (player.steamId)}
                {@const link = playerLink(player.steamId)}
                <div class="flex items-center gap-2 sm:gap-3 justify-end">
                  {@render classIcons(player, '')}
                  {#if link}
                    <a
                      href={link}
                      class="font-bold text-text-heading leading-tight truncate min-w-0 pr-1 pb-1 hover:text-primary-ink transition-colors {nameFontClass(
                        player.name,
                      )}"
                      style={teamShadow(leftTeam, 'name', 'bold')}
                      title={player.name}
                    >
                      {player.name}
                    </a>
                  {:else}
                    <span
                      class="font-bold text-text-heading leading-tight truncate min-w-0 pr-1 pb-1 {nameFontClass(
                        player.name,
                      )}"
                      style={teamShadow(leftTeam, 'name', 'bold')}
                      title={player.name}
                    >
                      {player.name}
                    </span>
                  {/if}
                </div>
              {/each}
            </div>
          </div>

          <div
            class="col-span-2 row-start-1 grid gap-2 @min-[32rem]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
          >
            <div
              class="flex flex-wrap items-center justify-center gap-2 @min-[32rem]:self-start @min-[32rem]:justify-start @min-[32rem]:pt-1"
            >
              {@render matchLabels()}
            </div>
            <!-- Equal side columns keep the dash on the center line the names split on,
                 even when the scores have different digit counts. -->
            <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 md:gap-6">
              <span
                class="justify-self-end text-6xl sm:text-7xl md:text-9xl font-black text-text-heading tabular-nums leading-none tracking-tighter"
                style={teamShadow(leftTeam, 'score', 'bold')}
              >
                {leftScore}
              </span>
              <span
                class="text-3xl sm:text-4xl md:text-6xl text-text-muted font-light leading-none select-none"
                aria-hidden="true">—</span
              >
              <span
                class="justify-self-start text-6xl sm:text-7xl md:text-9xl font-black tabular-nums leading-none tracking-tighter {log.aborted
                  ? 'text-text-heading'
                  : 'text-text-label'}"
                style={teamShadow(rightTeam, 'score', log.aborted ? 'bold' : 'muted')}
              >
                {rightScore}
              </span>
            </div>
          </div>

          <!-- Loser side: left-aligned, content pulls toward center -->
          <div class="space-y-3 text-left min-w-0">
            <div class="space-y-1">
              {#each rightPlayers as player (player.steamId)}
                {@const link = playerLink(player.steamId)}
                <div class="flex items-center gap-2 sm:gap-3 justify-start">
                  {#if link}
                    <a
                      href={link}
                      class="font-bold leading-tight truncate min-w-0 pr-1 pb-1 hover:text-primary-ink transition-colors {log.aborted
                        ? 'text-text-heading'
                        : 'text-text-label'} {nameFontClass(player.name)}"
                      style={teamShadow(rightTeam, 'name', log.aborted ? 'bold' : 'muted')}
                      title={player.name}
                    >
                      {player.name}
                    </a>
                  {:else}
                    <span
                      class="font-bold leading-tight truncate min-w-0 pr-1 pb-1 {log.aborted
                        ? 'text-text-heading'
                        : 'text-text-label'} {nameFontClass(player.name)}"
                      style={teamShadow(rightTeam, 'name', log.aborted ? 'bold' : 'muted')}
                      title={player.name}
                    >
                      {player.name}
                    </span>
                  {/if}
                  {@render classIcons(player, 'opacity-80')}
                </div>
              {/each}
            </div>
          </div>
        </div>
        {#if log.aborted}
          <p class="text-center text-text-muted text-sm">{i18n.t('log.aborted_no_winner')}</p>
        {/if}
      {:else}
        <div class="flex flex-wrap items-center gap-2">
          {@render matchLabels()}
        </div>
        {#if log.aborted}
          <div class="text-center py-6">
            <div class="text-4xl font-bold text-danger-ink mb-2">{i18n.t('log.match_aborted')}</div>
            <div class="text-text-muted text-sm">{i18n.t('log.no_result')}</div>
          </div>
        {/if}
      {/if}

      <!-- Head-to-head comparison strip: values clustered center (mirroring the score), share-bar below -->
      {#snippet statRow(
        label: string,
        winnerVal: number,
        loserVal: number,
        winnerDisplay: string,
        loserDisplay: string,
        showBar: boolean = true,
      )}
        {@const total = winnerVal + loserVal}
        {@const winnerPct = total > 0 ? (winnerVal / total) * 100 : 50}
        {@const loserPct = total > 0 ? (loserVal / total) * 100 : 50}
        <div class="space-y-1.5">
          <div
            class="text-center text-[10px] uppercase tracking-[0.25em] text-text-muted font-bold"
          >
            {label}
          </div>
          <div class="grid grid-cols-[1fr_auto_1fr] items-baseline gap-3 sm:gap-4">
            <span
              class="justify-self-end font-bold text-text-heading tabular-nums text-base md:text-lg whitespace-nowrap"
            >
              {winnerDisplay}
            </span>
            <span class="text-text-muted text-sm select-none" aria-hidden="true">—</span>
            <span
              class="justify-self-start font-bold text-text-label tabular-nums text-base md:text-lg whitespace-nowrap"
            >
              {loserDisplay}
            </span>
          </div>
          {#if showBar}
            <div class="h-2 bg-surface-input rounded-full overflow-hidden flex">
              <div
                class="{winnerBarClass} h-full opacity-70 transition-all"
                style="width: {winnerPct}%"
              ></div>
              <div
                class="{loserBarClass} h-full opacity-70 transition-all"
                style="width: {loserPct}%"
              ></div>
            </div>
          {/if}
        </div>
      {/snippet}

      {#if showComparison}
        <div class="space-y-3 pt-6 border-t border-border-default">
          {#if winnerStats.damage > 0 || loserStats.damage > 0}
            {@render statRow(
              i18n.t('log.damage'),
              winnerStats.damage,
              loserStats.damage,
              i18n.number(winnerStats.damage),
              i18n.number(loserStats.damage),
            )}
          {/if}
          {#if winnerStats.dpm > 0 || loserStats.dpm > 0}
            {@render statRow(
              'DPM',
              winnerStats.dpm,
              loserStats.dpm,
              i18n.number(winnerStats.dpm, { maximumFractionDigits: 0 }),
              i18n.number(loserStats.dpm, { maximumFractionDigits: 0 }),
            )}
          {/if}
          {#if winnerStats.accuracy !== null || loserStats.accuracy !== null}
            {@render statRow(
              i18n.t('log.accuracy'),
              winnerStats.accuracy ?? 0,
              loserStats.accuracy ?? 0,
              formatAccuracy(winnerStats.accuracy),
              formatAccuracy(loserStats.accuracy),
            )}
          {/if}
          {#if winnerStats.airshots.count > 0 || loserStats.airshots.count > 0}
            <!-- A side whose weapons cannot score airshots gets a dash, and the bar would only
                 compare it with nothing, so the row has none. -->
            {@render statRow(
              i18n.t('log.airshots'),
              winnerStats.airshots.count,
              loserStats.airshots.count,
              formatAirshots(winnerStats.airshots),
              formatAirshots(loserStats.airshots),
              winnerStats.airshots.possible && loserStats.airshots.possible,
            )}
          {/if}
        </div>
      {/if}

      <!-- Per-player weapon table: comparison frames the page, but each side reads naturally on its own -->
      {#snippet playerWeapons(player: PlayerRecord)}
        {@const weapons = filteredWeapons(player)}
        {#if weapons.length > 0}
          <div class="space-y-1.5">
            {#if !isOneVsOne}
              {@const link = playerLink(player.steamId)}
              <div class="flex items-center gap-2">
                {#if player.won}
                  <span class="text-warning-ink text-xs" aria-label={i18n.t('log.winner')}>★</span>
                {/if}
                {#if link}
                  <a
                    href={link}
                    class="text-xs font-bold hover:text-primary-ink transition-colors {player.won
                      ? 'text-text-heading'
                      : 'text-text-label'}">{player.name}</a
                  >
                {:else}
                  <span
                    class="text-xs font-bold {player.won ? 'text-text-heading' : 'text-text-label'}"
                    >{player.name}</span
                  >
                {/if}
                <span class="text-[10px] uppercase tracking-wider text-text-muted"
                  >{playerClasses(player).join(' / ')}</span
                >
              </div>
            {/if}
            <table class="w-full text-xs">
              <thead>
                <tr class="border-b border-border-default">
                  <th
                    scope="col"
                    class="text-[10px] uppercase tracking-wider text-text-muted font-bold pb-1.5 text-left"
                    >{i18n.t('log.col_weapon')}</th
                  >
                  <th
                    scope="col"
                    title={i18n.t('log.kills')}
                    class="text-[10px] uppercase tracking-wider text-text-muted font-bold pb-1.5 pl-3 text-right"
                    >{i18n.t('log.col_kills_short')}</th
                  >
                  <th
                    scope="col"
                    title={i18n.t('log.damage')}
                    class="text-[10px] uppercase tracking-wider text-text-muted font-bold pb-1.5 pl-3 text-right"
                    >{i18n.t('log.col_damage_short')}</th
                  >
                  <th
                    scope="col"
                    title={i18n.t('log.accuracy')}
                    class="text-[10px] uppercase tracking-wider text-text-muted font-bold pb-1.5 pl-3 text-right"
                    >{i18n.t('log.col_accuracy_short')}</th
                  >
                </tr>
              </thead>
              <tbody>
                {#each weapons as [weapon, w] (weapon)}
                  {@const kPct = weaponKillsPct(player, w)}
                  {@const dPct = weaponDamagePct(player, w)}
                  <tr>
                    <td class="py-1 text-text-label font-semibold whitespace-nowrap"
                      >{formatWeaponName(weapon)}</td
                    >
                    <td class="py-1 pl-3 text-right tabular-nums whitespace-nowrap">
                      <span class="text-text-body">{w.kills}</span>
                      {#if kPct !== null}
                        <span class="text-text-muted ml-1">({i18n.percent(kPct, 0)})</span>
                      {/if}
                    </td>
                    <td class="py-1 pl-3 text-right tabular-nums whitespace-nowrap">
                      <span class="text-text-body">{i18n.number(w.damage)}</span>
                      {#if dPct !== null}
                        <span class="text-text-muted ml-1">({i18n.percent(dPct, 0)})</span>
                      {/if}
                    </td>
                    <td class="py-1 pl-3 text-right tabular-nums text-text-body whitespace-nowrap"
                      >{weaponAccuracy(w.shotsFired, w.shotsHit)}</td
                    >
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      {/snippet}

      {#if winnerWeaponPlayers.length > 0 || loserWeaponPlayers.length > 0}
        <div class="space-y-3">
          <div class="text-[10px] uppercase tracking-[0.2em] font-semibold text-text-muted">
            {i18n.t('log.weapons')}
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10">
            <div class="space-y-4">
              {#each winnerWeaponPlayers as player (player.steamId)}
                {@render playerWeapons(player)}
              {/each}
            </div>
            <div class="space-y-4 opacity-80">
              {#each loserWeaponPlayers as player (player.steamId)}
                {@render playerWeapons(player)}
              {/each}
            </div>
          </div>
        </div>
      {/if}

      <!-- Match flow timeline: every kill in chronological order, colored by attacker team -->
      {#if flowSegments.length > 0}
        <div class="space-y-2">
          <div class="text-[10px] uppercase tracking-[0.2em] font-semibold text-text-muted">
            {i18n.t('log.match_flow')}
          </div>
          <div
            class="flex h-3 rounded-full overflow-hidden border border-border-default bg-surface-input"
          >
            {#each flowSegments as seg, i (i)}
              <div
                class="flex-1 min-w-[2px] opacity-70 transition-opacity hover:opacity-100 {seg.team ===
                'Red'
                  ? 'bg-danger-500'
                  : seg.team === 'Blue'
                    ? 'bg-info-500'
                    : 'bg-surface-hover'}"
                title={matchFlowTooltip(seg)}
              ></div>
            {/each}
          </div>
          <div class="flex justify-between text-xs font-mono text-text-muted">
            <span>0:00</span>
            <span>{formatDuration(log.durationSec)}</span>
          </div>
        </div>
      {/if}

      <!-- Class changes during the duel; MGEMod gives the opponent a point for one during a fight -->
      {#if classChanges.length > 0}
        {#snippet classMarker(cls: string)}
          {@const icon = classIcon(cls)}
          {#if icon}
            <img src={icon} alt={cls} title={cls} class="w-5 h-5 shrink-0" />
          {:else}
            <span class="text-text-body">{cls}</span>
          {/if}
        {/snippet}
        <div class="space-y-2">
          <div class="text-[10px] uppercase tracking-[0.2em] font-semibold text-text-muted">
            {i18n.t('log.class_changes')}
          </div>
          <ul class="space-y-1 text-sm">
            {#each classChanges as { change, previousClass }, i (i)}
              <li class="flex items-center gap-2 flex-wrap">
                <span class="font-mono text-text-muted text-xs">
                  {formatElapsedMatchTime(change.timestamp) ?? '—'}
                </span>
                <span class="text-text-label font-medium">{getPlayerName(change.steamId)}</span>
                <span class="inline-flex items-center gap-2">
                  {#if previousClass && previousClass !== 'unknown'}
                    {@render classMarker(previousClass)}
                  {/if}
                  <span class="text-text-muted" aria-hidden="true">→</span>
                  {@render classMarker(change.class)}
                </span>
                {#if change.pointToOpponent}
                  <Badge tooltip={i18n.t('log.class_change_point_hint')}
                    >{i18n.t('log.class_change_point', { name: opponentNames(change.steamId) })}</Badge
                  >
                {/if}
              </li>
            {/each}
          </ul>
        </div>
      {/if}

      <!-- Match metadata and raw log link -->
      <div
        class="flex items-center gap-x-3 gap-y-1 flex-wrap pt-4 border-t border-border-default text-xs text-text-muted"
      >
        {#if log.hostname}
          <span class="text-text-label font-medium">{log.hostname}</span>
          <span>·</span>
        {/if}
        <span>{log.map}</span>
        {#if cleanedArena}
          <span>·</span>
          <span>{cleanedArena}</span>
        {/if}
        <span>·</span>
        <span><DateTime iso={log.startedAt} /></span>
        {#if log.durationSec !== null}
          <span>·</span>
          <span>{formatDuration(log.durationSec)}</span>
        {/if}
        {#if log.rawLogUrl}
          <Button variant="secondary" size="sm" class="ml-auto" href={log.rawLogUrl} target="_blank">
            {i18n.t('log.download_raw')}
          </Button>
        {/if}
      </div>
    </div>
  </Card>

  <!-- Kill Events Timeline — collapsed by default; the match flow bar above is the at-a-glance story -->
  {#if killEvents.length > 0}
    <details class="log-section group">
      <summary
        class="cursor-pointer list-none flex items-center justify-between gap-3 py-3 px-4 rounded-lg bg-surface-card border border-border-default hover:bg-surface-hover transition-colors"
      >
        <div class="flex items-center gap-3">
          <svg
            class="size-4 shrink-0 text-text-muted transition-transform duration-200 group-open:rotate-90 group-hover:text-text-heading"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg
          >
          <span class="text-sm font-semibold text-text-heading uppercase tracking-wider"
            >{i18n.t('log.kill_events')}</span
          >
          <span class="text-xs text-text-muted font-mono">({killEvents.length})</span>
        </div>
        <span class="text-xs text-text-muted">{i18n.t('log.detailed_log')}</span>
      </summary>
      <div class="mt-3">
        <DataTable
          data={pagedKillEvents}
          columns={killColumns}
          compact={true}
          pagination={killEventsTotalPages > 1
            ? {
                currentPage: killEventsPage,
                totalPages: killEventsTotalPages,
                onPageChange: (p) => {
                  killEventsPage = p;
                },
                infoText: i18n.t('log.kill_events_count', {
                  count: i18n.number(killEvents.length),
                }),
              }
            : undefined}
        >
          {#snippet cell(event, col)}
            {#if col.key === 'time'}
              <span class="font-mono text-text-muted text-xs"
                >{formatTimestamp(event.timestamp)}</span
              >
            {:else if col.key === 'killer'}
              {#if playerLink(event.attackerSteamId)}
                <a
                  href={playerLink(event.attackerSteamId)}
                  class="text-text-label hover:text-primary-ink transition-colors"
                  >{getPlayerName(event.attackerSteamId)}</a
                >
              {:else}
                <span class="text-text-label">{getPlayerName(event.attackerSteamId)}</span>
              {/if}
            {:else if col.key === 'victim'}
              {#if playerLink(event.victimSteamId)}
                <a
                  href={playerLink(event.victimSteamId)}
                  class="text-text-label hover:text-primary-ink transition-colors"
                  >{getPlayerName(event.victimSteamId)}</a
                >
              {:else}
                <span class="text-text-label">{getPlayerName(event.victimSteamId)}</span>
              {/if}
            {:else if col.key === 'weapon'}
              <span class="text-text-body">{weaponName(event.weapon)}</span>
            {:else if col.key === 'flags'}
              {#if event.headshot || event.airshot}
                <div class="flex items-center justify-center gap-1">
                  {#if event.headshot}
                    <Badge color="orange" tooltip={i18n.t('log.headshot')}>HS</Badge>
                  {/if}
                  {#if event.airshot}
                    <Badge color="blue" tooltip={i18n.t('log.airshot')}>AS</Badge>
                  {/if}
                </div>
              {:else}
                <span class="text-text-muted">—</span>
              {/if}
            {/if}
          {/snippet}
        </DataTable>
      </div>
    </details>
  {/if}

  <!-- Chat Log — collapsed by default -->
  {#if log.parsedData.chat.length > 0}
    <details class="log-section group">
      <summary
        class="cursor-pointer list-none flex items-center justify-between gap-3 py-3 px-4 rounded-lg bg-surface-card border border-border-default hover:bg-surface-hover transition-colors"
      >
        <div class="flex items-center gap-3">
          <svg
            class="size-4 shrink-0 text-text-muted transition-transform duration-200 group-open:rotate-90 group-hover:text-text-heading"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg
          >
          <span class="text-sm font-semibold text-text-heading uppercase tracking-wider"
            >{i18n.t('log.chat_log')}</span
          >
          <span class="text-xs text-text-muted font-mono">({log.parsedData.chat.length})</span>
        </div>
      </summary>
      <Card class="mt-3">
        <div class="space-y-1">
          {#each log.parsedData.chat as msg, i (i)}
            <div class="flex items-start gap-3 text-sm py-1">
              <span class="font-mono text-text-muted text-xs shrink-0 mt-0.5">
                {formatTimestamp(msg.timestamp)}
              </span>
              {#if playerLink(msg.steamId)}
                <a
                  href={playerLink(msg.steamId)}
                  class="text-text-label font-medium shrink-0 hover:text-primary-ink transition-colors"
                  >{getPlayerName(msg.steamId)}</a
                >
              {:else}
                <span class="text-text-label font-medium shrink-0"
                  >{getPlayerName(msg.steamId)}</span
                >
              {/if}
              {#if msg.scope === 'team'}
                <Badge color="zinc">{i18n.t('log.team_chat')}</Badge>
              {/if}
              <span class="text-text-body break-words min-w-0">{msg.message}</span>
            </div>
          {/each}
        </div>
      </Card>
    </details>
  {/if}
</div>
