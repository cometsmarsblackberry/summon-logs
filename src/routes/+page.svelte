<!--
Adapted from mge.tf (https://github.com/mgetf/website-next),
src/routes/logs/+page.svelte at commit a2561bf.
Copyright (C) 2026 mge.tf contributors. Modified for summon-logs on 2026-11-27:
the list lives at the site root, links point at this site, and a filtered
player's name links to their Steam profile. Modified on 2026-12-01: text is
translated, and the format and date columns are wider to fit translations.
Modified on 2026-12-03: the map column shows the map's short name, with the
full file name as a tooltip. Modified on 2026-12-07: the list has the log-list
class, and the player filter the log-filter class, which themes can style.
Licensed under AGPL-3.0-or-later; see LICENSE.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import DataTable, { type Column } from '#lib/components/ui/DataTable.svelte';
  import Badge from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import DateTime from '#lib/components/ui/DateTime.svelte';
  import { classIcon } from '#lib/utils/classIcons.js';
  import { cleanArenaName } from '#lib/utils/arenaNames.js';
  import { friendlyMapName } from '#lib/utils/mapNames.js';
  import { getI18n } from '#lib/i18n/context.js';
  import type { Locale } from '#lib/i18n/index.js';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const i18n = getI18n();

  const pageTitle = $derived(`${i18n.t('home.title')} — ${data.siteName}`);
  const filterPlayer = $derived(data.filterPlayer);

  // Dates are longer in some languages' formats, e.g. "28 de set. de 2026, 23:59".
  const DATE_COLUMN_WIDTHS: Partial<Record<Locale, string>> = { pt: '180px', vi: '160px' };

  const columns: Column[] = $derived([
    { key: 'match', label: i18n.t('home.col_match') },
    { key: 'map', label: i18n.t('home.col_map'), width: '180px' },
    { key: 'format', label: i18n.t('home.col_format'), align: 'center', width: '96px' },
    {
      key: 'date',
      label: i18n.t('home.col_date'),
      align: 'right',
      width: DATE_COLUMN_WIDTHS[i18n.locale] ?? '140px',
    },
  ]);

  const perPage = $derived(
    data.pagination.totalPages > 0
      ? Math.ceil(data.pagination.total / data.pagination.totalPages)
      : data.logs.length,
  );
  const startItem = $derived((data.pagination.page - 1) * perPage + 1);
  const endItem = $derived(startItem + data.logs.length - 1);
  const infoText = $derived(
    i18n.t('home.showing', {
      start: i18n.number(startItem),
      end: i18n.number(endItem),
      total: i18n.number(data.pagination.total),
    }),
  );

  function goToPage(page: number) {
    const params = new URLSearchParams();
    params.set('page', String(page));
    if (filterPlayer) params.set('player', filterPlayer.steamId);
    goto(`?${params.toString()}`);
  }
</script>

<svelte:head>
  <title>{pageTitle}</title>
  <meta property="og:title" content={pageTitle} />
  <meta name="twitter:title" content={pageTitle} />
</svelte:head>

<div class="log-list max-w-4xl mx-auto px-4 pt-4 pb-8 [&_table]:min-w-[50rem]">
  <h1 class="sr-only">{i18n.t('home.title')}</h1>
  {#if filterPlayer}
    <div
      class="log-filter flex items-center justify-between gap-3 mb-6 px-4 py-3 rounded-lg bg-surface-card border border-border-default"
    >
      <span class="text-sm text-text-body">
        {#each i18n.parts('home.logs_for') as part, i (i)}
          {#if typeof part === 'string'}
            {part}
          {:else if part.name === 'player'}
            <a
              href="https://steamcommunity.com/profiles/{filterPlayer.steamId}"
              target="_blank"
              rel="noopener noreferrer"
              class="font-semibold text-text-heading hover:text-primary-ink transition-colors"
              >{filterPlayer.name ?? filterPlayer.steamId}</a
            >
          {/if}
        {/each}
      </span>
      <Button variant="ghost" size="sm" href="/">{i18n.t('home.clear_filter')}</Button>
    </div>
  {/if}
  <DataTable
    data={data.logs}
    {columns}
    compact={true}
    emptyMessage={i18n.t('home.empty')}
    pagination={{
      currentPage: data.pagination.page,
      totalPages: data.pagination.totalPages,
      onPageChange: goToPage,
      infoText,
    }}
  >
    {#snippet cell(log, col)}
      {#if col.key === 'match'}
        {#if log.preview}
          <a
            href="/{log.id}"
            class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-2 sm:gap-x-3 min-w-0 group py-0.5"
          >
            <div class="flex items-center gap-1.5 min-w-0 justify-end">
              <div class="flex items-center gap-0.5 shrink-0">
                {#each log.preview.winner.classes as cls, i (i)}
                  {@const icon = classIcon(cls)}
                  {#if icon}
                    <img src={icon} alt={cls} title={cls} class="w-5 h-5 shrink-0" />
                  {/if}
                {/each}
              </div>
              <span
                class="text-text-heading text-sm font-bold truncate group-hover:text-primary-ink transition-colors"
              >
                {log.preview.winner.names.join(' & ')}
              </span>
              <span class="text-text-heading font-black text-base tabular-nums shrink-0">
                {log.preview.winner.score}
              </span>
            </div>

            <span class="text-text-muted text-sm leading-6 select-none" aria-hidden="true">—</span>

            <div class="flex min-w-0 items-center gap-1">
              <div class="flex min-w-0 flex-1 items-center gap-1.5">
                <span
                  class="font-black text-base tabular-nums shrink-0 {log.aborted
                    ? 'text-text-heading'
                    : 'text-text-muted'}"
                >
                  {log.preview.loser.score}
                </span>
                <span
                  class="text-sm font-bold truncate {log.aborted
                    ? 'text-text-heading'
                    : 'text-text-label'}"
                >
                  {log.preview.loser.names.join(' & ')}
                </span>
                <div class="flex items-center gap-0.5 shrink-0 opacity-80">
                  {#each log.preview.loser.classes as cls, i (i)}
                    {@const icon = classIcon(cls)}
                    {#if icon}
                      <img src={icon} alt={cls} title={cls} class="w-5 h-5 shrink-0" />
                    {/if}
                  {/each}
                </div>
              </div>
              {#if log.aborted}
                <Badge color="red" class="shrink-0">{i18n.t('common.aborted')}</Badge>
              {/if}
            </div>
          </a>
        {:else}
          <a
            href="/{log.id}"
            class="text-text-muted text-sm hover:text-text-heading transition-colors italic"
          >
            {log.aborted
              ? i18n.t('home.aborted_match')
              : i18n.t('home.match_number', { id: log.mgeMatchId })}
          </a>
        {/if}
      {:else if col.key === 'map'}
        {@const arenaName = cleanArenaName(log.arena)}
        <div class="min-w-0">
          <span class="text-text-body text-sm truncate block" title={log.map}
            >{friendlyMapName(log.map)}</span
          >
          {#if arenaName}
            <p class="text-text-muted text-xs mt-0.5 truncate">{arenaName}</p>
          {/if}
        </div>
      {:else if col.key === 'format'}
        <Badge color={log.format === '1v1' ? 'purple' : 'blue'}>{log.format}</Badge>
      {:else if col.key === 'date'}
        <span class="text-text-muted text-xs tracking-tight whitespace-nowrap">
          <DateTime iso={log.startedAt} />
        </span>
      {/if}
    {/snippet}
  </DataTable>
</div>
