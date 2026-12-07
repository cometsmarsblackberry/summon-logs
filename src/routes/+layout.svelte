<script lang="ts">
  import '../app.css';
  import { onMount, type Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { page } from '$app/state';
  import { createI18n, LOCALE_NAMES, SUPPORTED_LOCALES } from '#lib/i18n/index.js';
  import { setI18n } from '#lib/i18n/context.js';
  import { splitSiteName } from '#lib/utils/siteName.js';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();
  const i18n = setI18n(createI18n(() => data));
  const description = $derived(page.data.description ?? i18n.t('meta.description'));
  const image = $derived(
    page.data.image ?? (data.ogImageUrl ? { url: data.ogImageUrl, alt: data.siteName } : null),
  );
  const pageUrl = $derived(data.publicUrl + page.url.pathname);
  const siteTitle = $derived(splitSiteName(data.siteName));

  const systemDark = new MediaQuery('(prefers-color-scheme: dark)');
  let selectedTheme = $state('');
  const isDark = $derived(selectedTheme ? selectedTheme === 'dark' : systemDark.current);
  const themeLabel = $derived(i18n.t(isDark ? 'nav.use_light_mode' : 'nav.use_dark_mode'));

  onMount(() => {
    selectedTheme = document.documentElement.dataset.theme ?? '';
  });

  function toggleTheme() {
    selectedTheme = isDark ? 'light' : 'dark';
    document.documentElement.dataset.theme = selectedTheme;
    try {
      localStorage.setItem('summon-theme', selectedTheme);
    } catch {
      // The selection still applies to this page.
    }
  }

  const CREDIT_LINKS: Record<string, { href: string; text: string }> = {
    mge_tf: { href: 'https://mge.tf', text: 'mge.tf' },
    parser: { href: 'https://github.com/mgetf/mge-logs-parser', text: 'mge-logs-parser' },
  };
</script>

<svelte:head>
  {#if data.faviconUrl}
    <link rel="icon" href={data.faviconUrl} />
  {/if}
  <meta name="description" content={description} />
  <meta property="og:site_name" content={data.siteName} />
  <meta property="og:type" content="website" />
  <meta property="og:url" content={pageUrl} />
  <meta property="og:description" content={description} />
  <meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />
  <meta name="twitter:description" content={description} />
  {#if image}
    <meta property="og:image" content={image.url} />
    {#if 'width' in image}
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content={String(image.width)} />
      <meta property="og:image:height" content={String(image.height)} />
    {/if}
    <meta property="og:image:alt" content={image.alt} />
    <meta name="twitter:image" content={image.url} />
    <meta name="twitter:image:alt" content={image.alt} />
  {/if}
</svelte:head>

<div class="site min-h-full flex flex-col bg-surface-page">
  <header class="site-header border-b border-border-default">
    <div class="site-header-content max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
      <a href="/" class="flex items-center gap-2 hover:opacity-80 transition-opacity">
        {#if data.logoUrl}
          <img
            src={data.logoUrl}
            alt=""
            width="28"
            height="28"
            class="site-logo size-7 shrink-0 object-contain"
          />
        {/if}
        <span class="site-title text-lg font-semibold"
          >{siteTitle.name}{#if siteTitle.suffix}<span class="site-title-tld">{siteTitle.suffix}</span>{/if}</span
        >
      </a>
      <nav class="site-nav flex items-center gap-2 sm:gap-4">
        {#if data.homeUrl}
          <a
            href={data.homeUrl}
            class="site-home-link text-right text-sm leading-tight text-text-muted hover:text-text-heading"
            >{i18n.t('nav.reserve_server')}</a
          >
        {/if}
        <button
          type="button"
          class="site-theme-toggle inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-input hover:text-text-heading focus-visible:outline-primary-ink"
          aria-label={themeLabel}
          title={themeLabel}
          onclick={toggleTheme}
        >
          {#if isDark}
            <svg class="size-[18px]" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
              aria-hidden="true">
              <circle cx="12" cy="12" r="4"></circle>
              <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41"></path>
            </svg>
          {:else}
            <svg class="size-[18px]" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
              aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"></path>
            </svg>
          {/if}
        </button>
      </nav>
    </div>
  </header>

  <main class="site-main flex-1">
    {@render children()}
  </main>

  <footer class="site-footer border-t border-border-default">
    <div class="site-footer-content max-w-4xl mx-auto px-4 py-4 text-text-muted">
      <div class="flex flex-col items-center justify-between gap-2 text-sm sm:flex-row">
        <div class="site-footer-links flex flex-wrap items-center justify-center gap-4">
          <a href={data.sourceUrl} class="hover:text-text-heading">{i18n.t('footer.source_code')}</a>
          {#if data.privacyUrl}
            <a href={data.privacyUrl} class="hover:text-text-heading">{i18n.t('footer.privacy')}</a>
          {/if}
          {#if data.discordUrl}
            <a href={data.discordUrl} aria-label="Discord" title="Discord" class="hover:text-text-heading">
              <svg class="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"></path>
              </svg>
            </a>
          {/if}
        </div>
        <!-- Without JavaScript the menu has no effect, as on Summon. -->
        <form method="POST" action="/set-language" class="site-language flex items-center gap-1">
          <input type="hidden" name="redirect" value={page.url.pathname + page.url.search} />
          <span aria-hidden="true">🌐</span>
          <select
            name="lang"
            aria-label={i18n.t('footer.language')}
            onchange={(event) => event.currentTarget.form?.requestSubmit()}
            class="language-select appearance-none bg-transparent border-none p-0 pr-3.5 cursor-pointer text-text-muted hover:text-text-heading focus-visible:outline focus-visible:outline-1 focus-visible:outline-border-input"
          >
            {#each SUPPORTED_LOCALES as code (code)}
              <option value={code} selected={code === data.locale}>{LOCALE_NAMES[code]}</option>
            {/each}
          </select>
        </form>
      </div>
      <p class="site-credits mt-2 text-center text-xs sm:text-left">
        {#each i18n.parts('footer.credits') as part, i (i)}
          {#if typeof part === 'string'}
            {part}
          {:else if part.name in CREDIT_LINKS}
            <a href={CREDIT_LINKS[part.name].href} class="underline hover:text-text-heading"
              >{CREDIT_LINKS[part.name].text}</a
            >
          {/if}
        {/each}
      </p>
    </div>
  </footer>
</div>
