<script lang="ts">
	import { page } from '$app/stores';
	$: shopPause = $page.data.shopPause as { until: string | null; untilLabel: string; message: string } | null;
	$: accent = ($page.data.customizations as any)?.button_color || '#7A4F60';
</script>

{#if shopPause}
	<div class="w-full px-4 py-2.5 text-center text-sm text-white" style="background-color: #7A4F60;">
		<span class="font-semibold">⏸️ Boutique en pause{shopPause.untilLabel ? ` · réouverture le ${shopPause.untilLabel}` : ''}</span>
		{#if shopPause.message}<span class="block text-[13px] opacity-90">{shopPause.message}</span>{/if}
	</div>
{/if}
<slot />
