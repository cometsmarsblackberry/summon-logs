<!--
Adapted from mge.tf (https://github.com/mgetf/website-next), src/lib/components/ui/Badge.svelte at commit a2561bf.
Copyright (C) 2026 mge.tf contributors. Modified for summon-logs on 2026-11-27:
tooltips use the title attribute instead of bits-ui. Modified on 2026-12-07: has the
badge class, which themes can style.
Licensed under AGPL-3.0-or-later; see LICENSE.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  type Color = 'green' | 'red' | 'yellow' | 'blue' | 'purple' | 'orange' | 'zinc';
  type Size = 'sm' | 'md';

  interface Props {
    color?: Color;
    size?: Size;
    tooltip?: string;
    class?: string;
    children: Snippet;
  }

  let { color = 'zinc', size = 'sm', tooltip, class: extraClass = '', children }: Props = $props();

  // Static lookup map required — Tailwind v4 does not support dynamic class interpolation.
  const colorClasses: Record<Color, string> = {
    green: 'bg-success-500/20 text-success-ink border border-success-500/30',
    red: 'bg-danger-500/20 text-danger-ink border border-danger-500/30',
    yellow: 'bg-warning-500/20 text-warning-ink border border-warning-500/30',
    blue: 'bg-info-500/20 text-info-ink border border-info-500/30',
    purple: 'bg-format-1v1-500/20 text-format-1v1-ink border border-format-1v1-500/30',
    orange: 'bg-primary-500/20 text-primary-ink border border-primary-500/30',
    zinc: 'bg-surface-hover text-text-body border border-border-input',
  };

  const sizeClasses: Record<Size, string> = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-3 py-1 text-sm',
  };

  const base = 'badge inline-flex items-center whitespace-nowrap rounded-full font-medium';
  const classes = $derived(
    `${base} ${sizeClasses[size]} ${colorClasses[color]} ${extraClass}`.trim(),
  );
</script>

<span class={classes} title={tooltip}>
  {@render children()}
</span>
