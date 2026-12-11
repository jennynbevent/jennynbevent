<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import { tierOf, tierDiscounts, formatEuro } from '$lib/cart/options';

	/** Quantité avec prix dégressifs : une ligne par palier, prix total à droite, badge de remise */
	export let fieldId: string;
	export let options: Array<{ label: string; price?: number }>;
	export let selected: string = '';
	export let buttonColor = '#BC90A5';

	const dispatch = createEventDispatcher<{ change: { fieldId: string; values: string } }>();

	$: discounts = tierDiscounts(options || []);
	$: rows = (options || []).map((o, i) => ({ label: o.label, tier: tierOf(o), discount: discounts[i] })).filter((r) => r.tier);
	// Fond très clair de la couleur du site pour la ligne choisie et les badges
	$: soft = `${buttonColor}1f`;
</script>

<div class="space-y-2" role="radiogroup">
	{#each rows as row}
		{@const isSel = selected === row.label}
		<label
			class="flex cursor-pointer items-center gap-3 rounded-xl border bg-white px-4 py-3 text-sm transition-colors sm:text-base"
			style={isSel ? `border-color: ${buttonColor}; background-color: ${soft};` : 'border-color: #e6e1e1;'}
		>
			<input type="radio" name={fieldId} value={row.label} checked={isSel} class="sr-only" on:change={() => dispatch('change', { fieldId, values: row.label })} />
			<span
				class="h-5 w-5 flex-none rounded-full border-2"
				style={isSel ? `border-color: ${buttonColor}; border-width: 6px;` : 'border-color: #cfc6c9;'}
				aria-hidden="true"
			></span>
			<span class="font-bold text-neutral-900">{row.tier?.quantity}</span>
			<span class="text-neutral-500">(à {formatEuro(row.tier?.unitPrice || 0)} l'unité)</span>
			<span class="flex-1"></span>
			{#if row.discount > 0}
				<span class="rounded-md border px-2 py-0.5 text-xs font-bold" style={`color: #7A4F60; border-color: ${buttonColor}; background-color: ${soft};`}>-{row.discount}%</span>
			{/if}
			<span class="min-w-[4.5rem] text-right font-bold text-neutral-900">{formatEuro(row.tier?.total || 0)}</span>
		</label>
	{/each}
</div>
