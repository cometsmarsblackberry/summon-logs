<script lang="ts">
  import { page } from '$app/state';
  import Button from '#lib/components/ui/Button.svelte';
  import { getI18n } from '#lib/i18n/context.js';

  const i18n = getI18n();
  const notFound = $derived(page.status === 404);
  const siteName = $derived((page.data.siteName as string | undefined) ?? '');
</script>

<svelte:head>
  <title>{siteName ? `${page.status} — ${siteName}` : String(page.status)}</title>
</svelte:head>

<div class="error-page max-w-4xl mx-auto px-4 py-16 text-center">
  <h1 class="text-5xl font-black text-text-heading mb-2">
    {notFound
      ? i18n.t('error.not_found_heading')
      : i18n.t('error.heading', { status: page.status })}
  </h1>
  <p class="text-xl text-text-body mb-8">
    {notFound ? i18n.t('error.not_found_message') : i18n.t('error.message')}
  </p>
  <Button variant="secondary" href="/">{i18n.t('error.back_home')}</Button>
</div>
