<script lang="ts">
  import { getI18n } from '#lib/i18n/context.js';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const i18n = getI18n();
</script>

<svelte:head>
  <title>{i18n.t('privacy.heading')} — {data.siteName}</title>
</svelte:head>

<div class="max-w-3xl mx-auto px-4 pt-6 pb-12">
  <h1 class="text-2xl font-bold text-text-heading">{i18n.t('privacy.heading')}</h1>
  {#if data.policy.locale !== data.locale}
    <p class="mt-2 text-sm text-text-muted">{i18n.t('privacy.english_only')}</p>
  {/if}
  <!-- The operator's own HTML from PRIVACY_DIR, so it is trusted like the site's configuration. -->
  <div class="policy mt-4" lang={data.policy.locale}>
    {@html data.policy.html}
  </div>
</div>

<style>
  .policy {
    color: var(--color-text-body);
    line-height: 1.7;
    overflow-wrap: break-word;
  }

  .policy :global(h2) {
    margin-top: 2rem;
    margin-bottom: 0.5rem;
    font-size: 1.125rem;
    font-weight: 700;
    color: var(--color-text-heading);
  }

  .policy :global(h3) {
    margin-top: 1.25rem;
    margin-bottom: 0.25rem;
    font-weight: 600;
    color: var(--color-text-label);
  }

  .policy :global(:is(p, ul, ol, table)) {
    margin-bottom: 0.75rem;
  }

  .policy :global(ul) {
    list-style: disc;
    padding-left: 1.5rem;
  }

  .policy :global(ol) {
    list-style: decimal;
    padding-left: 1.5rem;
  }

  .policy :global(li + li) {
    margin-top: 0.25rem;
  }

  .policy :global(a) {
    color: var(--color-primary-ink);
    text-decoration: underline;
  }

  .policy :global(strong) {
    font-weight: 600;
    color: var(--color-text-label);
  }

  .policy :global(code) {
    font-family: var(--font-mono);
    font-size: 0.875em;
    padding: 0.1em 0.3em;
    border-radius: 0.25rem;
    background: var(--color-surface-input);
  }

  /* Wide tables scroll on their own instead of widening the page. */
  .policy :global(table) {
    display: block;
    max-width: 100%;
    overflow-x: auto;
    border-collapse: collapse;
    font-size: 0.875rem;
  }

  .policy :global(:is(th, td)) {
    padding: 0.5rem 1.5rem 0.5rem 0;
    border-bottom: 1px solid var(--color-border-default);
    text-align: left;
    vertical-align: top;
  }

  .policy :global(th) {
    font-weight: 600;
    color: var(--color-text-label);
  }
</style>
