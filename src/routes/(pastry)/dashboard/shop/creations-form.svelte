<script lang="ts">
	// « Nos réalisations » : photos de créations clients affichées en bas de la page d'accueil
	import { enhance } from '$app/forms';
	import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Images, Upload, X, ArrowLeft, ArrowRight, Loader2, Check } from 'lucide-svelte';

	export let creations: Array<{ image_url: string; title: string | null; subtitle: string | null; description?: string | null; text_align?: string | null; creation_date?: string | null }> = [];
	export let ready = true;
	/** Colonnes description / alignement / date présentes (commande SQL lancée) */
	export let details = true;

	const MAX = 12;
	let items = creations.map((c) => ({
		image_url: c.image_url,
		title: c.title || '',
		subtitle: c.subtitle || '',
		description: c.description || '',
		text_align: c.text_align || 'left',
		creation_date: c.creation_date ? String(c.creation_date).slice(0, 10) : ''
	}));
	const ALIGNS = [
		{ v: 'left', label: '⬅ Gauche' },
		{ v: 'center', label: '↔ Centre' },
		{ v: 'right', label: 'Droite ➡' }
	];
	let uploading = false;
	let error = '';
	let saving = false;
	let saved = false;
	let input: HTMLInputElement;

	// Réduit la photo avant l'envoi (taille max 2000 px, JPEG) pour un envoi rapide
	async function shrink(file: File): Promise<Blob> {
		try {
			const bmp = await createImageBitmap(file);
			const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(bmp.width * scale);
			canvas.height = Math.round(bmp.height * scale);
			canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
			const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.86));
			return blob || file;
		} catch {
			return file;
		}
	}

	async function onFiles(e: Event) {
		const files = Array.from((e.target as HTMLInputElement).files || []);
		error = '';
		saved = false;
		uploading = true;
		try {
			for (const file of files) {
				if (items.length >= MAX) {
					error = `${MAX} photos maximum.`;
					break;
				}
				const body = new FormData();
				const blob = await shrink(file);
				body.set('file', new File([blob], (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg', { type: blob.type || 'image/jpeg' }));
				const res = await fetch('/api/upload-option-image', { method: 'POST', body });
				const result = await res.json().catch(() => ({}));
				if (!res.ok || !result.url) throw new Error(result.error || "L'envoi a échoué, réessayez.");
				items = [...items, { image_url: result.url, title: '', subtitle: '', description: '', text_align: 'left', creation_date: '' }];
			}
		} catch (err) {
			error = err instanceof Error ? err.message : "L'envoi a échoué, réessayez.";
		} finally {
			uploading = false;
			if (input) input.value = '';
		}
	}

	function move(i: number, d: number) {
		const j = i + d;
		if (j < 0 || j >= items.length) return;
		const copy = [...items];
		[copy[i], copy[j]] = [copy[j], copy[i]];
		items = copy;
		saved = false;
	}
	function remove(i: number) {
		items = items.filter((_, k) => k !== i);
		saved = false;
	}
</script>

<Card class="shadow-sm">
	<CardHeader class="pb-6">
		<div class="flex items-center space-x-4">
			<Images class="h-7 w-7 text-primary" />
			<div>
				<CardTitle class="text-xl">Nos réalisations</CardTitle>
				<CardDescription class="text-base">
					Les photos de vos créations clients, affichées en bas de votre page d'accueil. Jusqu'à {MAX} photos.
				</CardDescription>
			</div>
		</div>
	</CardHeader>
	<CardContent class="pt-0">
		{#if !ready}
			<p class="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
				Lancez d'abord la commande SQL de la mise à jour dans Supabase pour pouvoir enregistrer vos réalisations.
			</p>
		{/if}
		{#if ready && !details}
			<p class="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
				Lancez la commande SQL de la mise à jour dans Supabase pour pouvoir ajouter une description et une date à vos réalisations.
			</p>
		{/if}
		<form
			method="POST"
			action="?/updateCreations"
			use:enhance={() => {
				saving = true;
				error = '';
				return async ({ result, update }) => {
					saving = false;
					if (result.type === 'success') {
						saved = true;
					} else if (result.type === 'failure') {
						error = String(result.data?.creationsError || "L'enregistrement a échoué.");
					}
					await update({ reset: false, invalidateAll: false });
				};
			}}
		>
			<input type="hidden" name="creations" value={JSON.stringify(items)} />

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each items as item, i (item.image_url + i)}
					<div class="overflow-hidden rounded-xl border bg-white">
						<div class="relative aspect-[4/5] bg-neutral-100">
							<img src={item.image_url} alt={item.title || 'Réalisation'} class="h-full w-full object-cover" />
							<div class="absolute left-2 top-2 flex gap-1.5">
								<button type="button" on:click={() => move(i, -1)} disabled={i === 0} class="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-neutral-700 shadow disabled:opacity-40" title="Avancer">
									<ArrowLeft class="h-4 w-4" />
								</button>
								<button type="button" on:click={() => move(i, 1)} disabled={i === items.length - 1} class="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-neutral-700 shadow disabled:opacity-40" title="Reculer">
									<ArrowRight class="h-4 w-4" />
								</button>
							</div>
							<button type="button" on:click={() => remove(i)} class="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-red-600 text-white shadow" title="Supprimer">
								<X class="h-4 w-4" />
							</button>
						</div>
						<div class="space-y-2 p-3">
							<label class="block text-xs font-semibold text-neutral-600">
								Titre
								<input bind:value={item.title} on:input={() => (saved = false)} maxlength="80" placeholder="Ex : Panneau de bienvenue" class="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal text-neutral-900" />
							</label>
							<label class="block text-xs font-semibold text-neutral-600">
								Sous-texte
								<input bind:value={item.subtitle} on:input={() => (saved = false)} maxlength="120" placeholder="Ex : Mehendi de Sofia · juin 2026" class="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal text-neutral-900" />
							</label>
							{#if details}
								<label class="block text-xs font-semibold text-neutral-600">
									Description <span class="font-normal text-neutral-400">(visible seulement au clic · Entrée pour aller à la ligne)</span>
									<textarea bind:value={item.description} on:input={() => (saved = false)} maxlength="2000" rows="5" placeholder="Racontez cette réalisation…" class="mt-1 w-full resize-y rounded-lg border px-3 py-2 text-sm font-normal text-neutral-900" style="text-align: {item.text_align};"></textarea>
								</label>
								<div class="text-xs font-semibold text-neutral-600">
									Alignement du texte
									<div class="mt-1 flex gap-1.5">
										{#each ALIGNS as a}
											<button
												type="button"
												on:click={() => { item.text_align = a.v; items = items; saved = false; }}
												class="flex-1 rounded-lg border-[1.5px] px-1 py-1.5 text-xs font-semibold {item.text_align === a.v ? 'border-[#7A4F60] bg-[#FBF6F8] text-[#7A4F60]' : 'border-neutral-200 text-neutral-600'}"
											>{a.label}</button>
										{/each}
									</div>
								</div>
								<label class="block text-xs font-semibold text-neutral-600">
									Date <span class="font-normal text-neutral-400">(facultatif)</span>
									<input type="date" bind:value={item.creation_date} on:input={() => (saved = false)} class="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal text-neutral-900" />
								</label>
							{/if}
						</div>
					</div>
				{/each}

				{#if items.length < MAX}
					<button
						type="button"
						on:click={() => input.click()}
						disabled={uploading}
						class="flex min-h-[280px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#d9c9cf] bg-[#fcfafb] p-6 text-neutral-600 hover:bg-[#F3E6EA]/40"
					>
						<span class="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#F3E6EA] text-[#7A4F60]">
							{#if uploading}<Loader2 class="h-6 w-6 animate-spin" />{:else}<Upload class="h-6 w-6" />{/if}
						</span>
						<span class="font-semibold">{uploading ? 'Envoi en cours…' : 'Ajouter une réalisation'}</span>
						<span class="mt-1 text-xs text-neutral-500">Photo JPG, PNG ou HEIC · gardez la création au centre</span>
						<span class="text-xs text-neutral-500">{items.length}/{MAX}</span>
					</button>
				{/if}
			</div>
			<input bind:this={input} type="file" accept="image/*" multiple class="hidden" on:change={onFiles} />

			{#if error}<p class="mt-4 text-sm text-red-600">{error}</p>{/if}

			<div class="mt-6 flex items-center justify-end gap-3">
				{#if saved}<span class="flex items-center gap-1 text-sm text-green-700"><Check class="h-4 w-4" /> Réalisations enregistrées</span>{/if}
				<Button type="submit" disabled={saving || uploading || !ready}>
					{saving ? 'Enregistrement…' : 'Enregistrer'}
				</Button>
			</div>
		</form>
	</CardContent>
</Card>
