<script lang="ts">
	import { enhance } from '$app/forms';
	import { isPaused, type ShopPause } from '$lib/shop/pause';
	export let pause: ShopPause;
	export let ready = true;
	let on = pause.on;
	let until = pause.until || '';
	let message = pause.message || '';
	let saving = false;
	let saved = '';
	let err = '';
	$: activeNow = isPaused({ on, until: until || null, message });
</script>

<div class="rounded-2xl border p-5 {on ? 'border-[#7A4F60] bg-[#FBF6F8]' : 'border-gray-200 bg-white'}">
	<form
		method="POST"
		action="?/updatePause"
		use:enhance={() => {
			saving = true;
			saved = '';
			err = '';
			return async ({ result }) => {
				saving = false;
				if (result.type === 'success') saved = 'Enregistré ✓';
				else if (result.type === 'failure') err = String(result.data?.error || 'Erreur');
				else err = 'Erreur, réessaie.';
			};
		}}
	>
		<label class="flex cursor-pointer items-center justify-between gap-4">
			<span>
				<span class="block text-base font-semibold">⏸️ Boutique en pause</span>
				<span class="block text-sm text-muted-foreground">Les articles restent visibles, mais personne ne peut commander.</span>
			</span>
			<input type="checkbox" name="on" bind:checked={on} class="h-6 w-6 accent-[#7A4F60]" />
		</label>
		{#if on}
			<div class="mt-4 grid gap-3 sm:grid-cols-2">
				<label class="text-sm">
					<span class="mb-1 block font-medium">Réouverture prévue <span class="font-normal text-muted-foreground">(facultatif)</span></span>
					<input type="date" name="until" bind:value={until} class="h-10 w-full rounded-md border px-3" />
					<span class="mt-1 block text-xs text-muted-foreground">Ce jour-là, la boutique rouvre toute seule.</span>
				</label>
				<label class="text-sm sm:col-span-2">
					<span class="mb-1 block font-medium">Message affiché aux clients <span class="font-normal text-muted-foreground">(facultatif)</span></span>
					<textarea name="message" bind:value={message} maxlength="300" rows="2" placeholder="Je prends quelques jours de repos. Les commandes rouvrent bientôt !" class="w-full rounded-md border px-3 py-2"></textarea>
				</label>
			</div>
			{#if !activeNow}
				<p class="mt-2 text-sm text-amber-700">La date de réouverture est déjà passée : la boutique est ouverte.</p>
			{/if}
		{/if}
		<div class="mt-4 flex items-center gap-3">
			<button type="submit" disabled={saving || !ready} class="rounded-lg bg-[#7A4F60] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
			{#if saved}<span class="text-sm text-green-700">{saved}</span>{/if}
			{#if err}<span class="text-sm text-red-700">{err}</span>{/if}
			{#if !ready}<span class="text-sm text-amber-700">Lance d'abord le SQL « pause » dans Supabase.</span>{/if}
		</div>
	</form>
</div>
