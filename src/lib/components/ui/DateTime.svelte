<script lang="ts">
  import { onMount } from 'svelte';
  import { dateTimeFormat } from '#lib/i18n/index.js';
  import { getI18n } from '#lib/i18n/context.js';

  let { iso }: { iso: string | null } = $props();
  const i18n = getI18n();
  const date = $derived(iso ? new Date(iso) : null);
  const utcFormatter = $derived(dateTimeFormat(i18n.locale, 'UTC'));
  const localFormatter = $derived(dateTimeFormat(i18n.locale));
  // The server renders UTC; the browser then shows the viewer's own time zone.
  let useLocalTime = $state(false);

  onMount(() => {
    useLocalTime = true;
  });
</script>

{#if date && !Number.isNaN(date.getTime())}
  <time datetime={date.toISOString()} title={`${utcFormatter.format(date)} UTC`}>
    {(useLocalTime ? localFormatter : utcFormatter).format(date)}
  </time>
{:else}
  —
{/if}
