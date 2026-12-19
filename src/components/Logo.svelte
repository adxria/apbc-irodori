<script lang="ts">
  import { studio } from '../lib/studio.svelte';
  import { lchToCss } from '../lib/color/oklab';

  let { size = 22 }: { size?: number } = $props();
</script>

<!-- Three overlapping layers in the current palette, at 60-30-10 proportions. -->
<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
  <rect x="2" y="3" width="14.4" height="18" rx="2.5" fill={lchToCss(studio.palette.primary)} />
  <rect x="10" y="6" width="8" height="15" rx="2.5" fill={lchToCss(studio.palette.secondary)} stroke="var(--ground)" stroke-width="1.5" />
  <rect x="16" y="9" width="6" height="12" rx="2.5" fill={lchToCss(studio.palette.accent)} stroke="var(--ground)" stroke-width="1.5" />
</svg>
