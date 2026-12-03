<!--
Adapted from mge.tf (https://github.com/mgetf/website-next), src/lib/components/layout/PageHero.svelte at commit a2561bf.
Copyright (C) 2026 mge.tf contributors.
Licensed under AGPL-3.0-or-later; see LICENSE.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = {
    title?: string;
    subtitle?: string;
    maxWidth?: string;
    border?: boolean;
    class?: string;
    children?: Snippet;
  };

  let {
    title,
    subtitle,
    maxWidth = 'max-w-6xl',
    border = false,
    class: extraClass = '',
    children,
  }: Props = $props();
</script>

<section
  class="relative py-12 bg-gradient-to-b from-surface-page/80 to-surface-card/60 backdrop-blur-sm{border
    ? ' border-b border-border-default'
    : ''} {extraClass}"
>
  <div class="{maxWidth} mx-auto px-4">
    {#if children}
      {@render children()}
    {:else}
      <h1 class="text-5xl font-black text-text-heading mb-2">{title}</h1>
      {#if subtitle}
        <p class="text-xl text-text-body">{subtitle}</p>
      {/if}
    {/if}
  </div>
</section>
