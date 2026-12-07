<script lang="ts">
  import { getI18n } from '#lib/i18n/context.js';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const i18n = getI18n();
</script>

<svelte:head>
  <title>{i18n.t('privacy.heading')} — {data.siteName}</title>
</svelte:head>

<div class="privacy-page max-w-3xl mx-auto px-4 pt-6 pb-12">
  <h1 class="text-2xl font-bold text-text-heading">{i18n.t('privacy.heading')}</h1>
  {#if data.policy.locale !== data.locale}
    <p class="mt-2 text-sm text-text-muted">{i18n.t('privacy.english_only')}</p>
  {/if}
  <!-- The operator's own HTML from PRIVACY_DIR, so it is trusted like the site's configuration. -->
  <div class="policy mt-4" lang={data.policy.locale}>
    {@html data.policy.html}
  </div>
</div>
