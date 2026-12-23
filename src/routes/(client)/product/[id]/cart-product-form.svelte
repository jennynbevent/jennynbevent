<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import * as Form from '$lib/components/ui/form';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Textarea } from '$lib/components/ui/textarea';
	import { tierOf, tierDiscounts, formatEuro, qtyTierFor, freeQtyConfig, freeQtyTier } from '$lib/cart/options';
	import { optionIcon } from '$lib/utils/option-icon';
	import { ChevronDown, X, Check } from 'lucide-svelte';
	import { fade, fly } from 'svelte/transition';
	import { superForm } from 'sveltekit-superforms/client';
	import { zodClient } from 'sveltekit-superforms/adapters';
	import type { SuperValidated } from 'sveltekit-superforms';
	import { createCartSchema } from './schema';
	import { addToCart, type CartItem } from '$lib/cart/store';

	/** Fiche article avec panier : personnalisation seulement (contact et date dans le panier) */
	export let data: SuperValidated<any>;
	export let shop: { id: string; profile_id?: string };
	export let product: any;
	export let customFields: Array<{
		id: string;
		label: string;
		type: 'short-text' | 'long-text' | 'number' | 'single-select' | 'multi-select' | 'quantity-tiers';
		required: boolean;
		options?: Array<{ label: string; price?: number; image_url?: string; description?: string; disabled?: boolean }>;
	}>;
	export let customizations: any;

	$: buttonColor = customizations?.button_color || '#BC90A5';
	$: buttonStyle = `background-color: ${buttonColor}; color: ${customizations?.button_text_color || '#ffffff'};`;
	$: outlineStyle = `border-color: ${buttonColor}; color: #7A4F60; background-color: white;`;

	let intent: 'add' | 'order' = 'add';
	let added: CartItem | null = null;
	let errorText = '';

	const form = superForm(data, {
		id: 'cart',
		validators: zodClient(createCartSchema(customFields)),
		dataType: 'json',
		resetForm: false,
		onSubmit: () => {
			errorText = '';
			added = null;
		},
		onResult: ({ result }) => {
			if (result.type === 'failure') errorText = (result.data as any)?.error || '';
		},
		onUpdated: ({ form: f }) => {
			const item = (f.message as any)?.cartItem as CartItem | undefined;
			if (!item) return;
			if (!addToCart(item)) {
				errorText = 'Votre panier est plein (20 articles maximum).';
				return;
			}
			if (intent === 'order') goto('/panier');
			else added = item;
		},
	});
	const { form: formData, enhance, submitting } = form;

	$: if (!$formData.customization_data) $formData.customization_data = {};
	// Quantité libre (+ / −) : la quantité minimum est choisie d'office
	$: if ($formData.customization_data) {
		for (const f of customFields) {
			const cfg = f.type === 'quantity-tiers' ? freeQtyConfig(f.options) : null;
			const cur = $formData.customization_data[f.id];
			if (cfg && (cur === undefined || cur === null || cur === '')) {
				$formData.customization_data = { ...$formData.customization_data, [f.id]: String(cfg.min) };
			}
		}
	}
	$: showDeliveryOptions = !!product?.show_delivery_options;

	$: totalPrice = (() => {
		// « Quantité avec prix dégressifs » choisie : elle remplace le prix de base
		const qtyField = customFields.find((f) => f.type === 'quantity-tiers' && $formData.customization_data?.[f.id]);
		const qtyTier = qtyField ? qtyTierFor(qtyField.options, $formData.customization_data?.[qtyField.id]) : null;
		let total = qtyTier ? qtyTier.total : Number(product.base_price) || 0;
		customFields.forEach((field) => {
			const v = $formData.customization_data?.[field.id];
			if (field.type === 'single-select' && v) total += field.options?.find((o) => o.label === v)?.price || 0;
			else if (field.type === 'multi-select' && Array.isArray(v))
				(v as string[]).forEach((label) => (total += field.options?.find((o) => o.label === label)?.price || 0));
		});
		return total;
	})();

	// ----- Rubriques façon « ligne + flèche », les choix s'ouvrent dans un panneau à droite -----
	type Field = (typeof customFields)[number];
	let openField: Field | null = null;
	function openDrawer(f: Field) {
		openField = f;
		// Quantité libre : on part du minimum
		const cfg = f.type === 'quantity-tiers' ? freeQtyConfig(f.options) : null;
		if (cfg && !$formData.customization_data?.[f.id]) setValue(f.id, String(cfg.min));
	}
	/** Quantité libre : ramène le nombre tapé sur une valeur possible (minimum, lots, maximum) */
	function snapQty(cfg: NonNullable<ReturnType<typeof freeQtyConfig>>, q: number) {
		if (!Number.isFinite(q) || q < cfg.min) q = cfg.min;
		q = cfg.min + Math.ceil((q - cfg.min) / cfg.step) * cfg.step;
		if (cfg.max && q > cfg.max) q = cfg.min + Math.floor((cfg.max - cfg.min) / cfg.step) * cfg.step;
		return q;
	}
	function closeDrawer() {
		openField = null;
	}
	function setValue(id: string, v: any) {
		$formData.customization_data = { ...$formData.customization_data, [id]: v };
	}
	function toggleMulti(id: string, label: string) {
		const cur: string[] = Array.isArray($formData.customization_data?.[id]) ? $formData.customization_data[id] : [];
		setValue(id, cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label]);
	}
	function tierFor(f: Field, v: any) {
		return qtyTierFor(f.options, v);
	}
	/** Texte affiché à droite du nom de la rubrique */
	function shownValue(f: Field, v: any): string {
		if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) return '';
		if (f.type === 'quantity-tiers') {
			const t = tierFor(f, v);
			return t ? `${t.quantity} (à ${formatEuro(t.unitPrice)} l'unité)` : String(v);
		}
		if (f.type === 'single-select') {
			const price = f.options?.find((o) => o.label === v)?.price || 0;
			return price > 0 ? `${v} (+${formatEuro(price)})` : String(v);
		}
		if (Array.isArray(v)) return v.join(', ');
		return String(v);
	}
	/** « Date (Exemple : 22 Septembre 2026) » → nom « Date » + exemple « Exemple : 22 Septembre 2026 » */
	function splitLabel(label: string) {
		const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(label || '');
		return m && m[1] ? { name: m[1], hint: m[2] } : { name: label, hint: '' };
	}
	/** Photo du choix sélectionné (rubrique à choix unique), affichée dans le rond de la ligne */
	function selectedImage(f: Field, v: any): string | undefined {
		if (f.type !== 'single-select' || !v) return undefined;
		return f.options?.find((o) => o.label === v)?.image_url || undefined;
	}
	$: softColor = `${buttonColor}26`;
	$: drawerTiers = openField?.type === 'quantity-tiers' ? (() => {
		const d = tierDiscounts(openField?.options || []);
		return (openField?.options || []).map((o, i) => ({ label: o.label, tier: tierOf(o), discount: d[i] })).filter((r) => r.tier);
	})() : [];

	const formatPrice = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n);

	let qrUploading = false;
	let qrError = '';
	// Option « Votre photo »
	$: showPhotoUpload = !!product?.show_photo_upload;
	let photoInput: HTMLInputElement;
	let photoUploading = false;
	let photoError = '';
	/** Réduit la photo (max 2500 px) pour un envoi rapide, en gardant une bonne qualité d'impression */
	async function shrinkPhoto(file: File): Promise<File> {
		try {
			const bmp = await createImageBitmap(file);
			const scale = Math.min(1, 2500 / Math.max(bmp.width, bmp.height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(bmp.width * scale);
			canvas.height = Math.round(bmp.height * scale);
			canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
			const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
			if (!blob) return file;
			return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
		} catch {
			return file;
		}
	}
	async function onPhotoSelected(event: Event) {
		const original = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!original) return;
		photoError = '';
		photoUploading = true;
		try {
			const file = await shrinkPhoto(original);
			const body = new FormData();
			body.set('file', file);
			const res = await fetch('/api/upload-qr-code', { method: 'POST', body });
			const result = await res.json().catch(() => ({}));
			if (!res.ok || !result.url) throw new Error(result.error || "L'envoi a échoué, réessayez.");
			$formData.photo_url = result.url;
		} catch (e) {
			photoError = e instanceof Error ? e.message : "L'envoi a échoué, réessayez.";
		} finally {
			photoUploading = false;
			if (photoInput) photoInput.value = '';
		}
	}

	let qrInput: HTMLInputElement;
	async function onQrSelected(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		qrError = '';
		qrUploading = true;
		try {
			const body = new FormData();
			body.set('file', file);
			const res = await fetch('/api/upload-qr-code', { method: 'POST', body });
			const result = await res.json().catch(() => ({}));
			if (!res.ok || !result.url) throw new Error(result.error || "L'envoi a échoué, réessayez.");
			$formData.qr_code_url = result.url;
		} catch (e) {
			qrError = e instanceof Error ? e.message : "L'envoi a échoué, réessayez.";
		} finally {
			qrUploading = false;
			if (qrInput) qrInput.value = '';
		}
	}
</script>

<form method="POST" action="?/addToCart" use:enhance class="relative">
	<input type="hidden" name="shopId" value={shop.id} />
	<Form.Errors {form} />

	<div class="space-y-8">
		{#if customFields && customFields.length > 0}
			<div>
				{#each customFields as field (field.id)}
					{@const v = $formData.customization_data?.[field.id]}
					{@const shown = shownValue(field, v)}
					{@const qty = field.type === 'quantity-tiers' ? tierFor(field, v)?.quantity : null}
					{@const img = selectedImage(field, v)}
					<div class="border-b" style="border-color: rgba(0, 0, 0, 0.1);">
					<Form.Field {form} name={`customization_data.${field.id}`} class="space-y-0">
						<button type="button" class="flex w-full items-center gap-4 py-3.5 text-left" on:click={() => openDrawer(field)}>
							<span class="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-full sm:h-14 sm:w-14" style={`background-color: ${softColor}; color: #7A4F60;`}>
								{#if img}
									<img src={img} alt="" class="h-full w-full object-cover" />
								{:else if qty}
									<span class="text-[15px] font-semibold sm:text-base">{qty}</span>
								{:else}
									<svelte:component this={optionIcon(field.label, field.type)} class="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.5} />
								{/if}
							</span>
							<span class="min-w-0 flex-1 text-[15px] leading-snug sm:text-base">
								<span class="font-bold text-neutral-900">{splitLabel(field.label).name} :</span>
								{#if shown}
									<span class="text-neutral-700">{shown}</span>
								{:else if field.required}
									<span class="italic" style={`color: ${buttonColor};`}>{field.type.includes('select') || field.type === 'quantity-tiers' ? 'à choisir' : 'à compléter'}</span>
								{:else}
									<span class="italic text-neutral-400">facultatif</span>
								{/if}
							</span>
							<ChevronDown class="h-5 w-5 flex-none text-neutral-600" strokeWidth={1.5} />
						</button>
						<Form.FieldErrors class="pb-2" />
					</Form.Field>
					</div>
				{/each}
			</div>
		{/if}

		{#if showPhotoUpload}
			<div class="space-y-2">
				<h3 class="text-lg font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-xl" style="letter-spacing: -0.02em;">
					Votre photo <span class="text-sm font-normal text-neutral-500">(facultatif)</span>
				</h3>
				{#if $formData.photo_url}
					<div class="flex items-center gap-3 rounded-xl border bg-white p-3">
						<img src={$formData.photo_url} alt="Votre photo" class="h-16 w-16 rounded object-cover" />
						<span class="flex-1 text-sm text-neutral-700">Photo ajoutée ✓</span>
						<button type="button" class="text-sm font-medium text-neutral-600 underline" on:click={() => ($formData.photo_url = '')}>Retirer</button>
					</div>
				{:else}
					<label class="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed bg-white p-4 text-sm text-neutral-600 hover:border-neutral-500" style={`border-color: ${buttonColor};`}>
						<span class="text-2xl" aria-hidden="true">🖼️</span>
						<span>
							<span class="block font-medium text-neutral-900">{photoUploading ? 'Envoi en cours…' : 'Ajouter ma photo'}</span>
							<span class="block text-xs">Photo JPG ou PNG, en bonne qualité de préférence</span>
						</span>
						<input bind:this={photoInput} type="file" accept="image/*" class="sr-only" disabled={photoUploading} on:change={onPhotoSelected} />
					</label>
				{/if}
				{#if photoError}<p class="text-sm font-medium text-destructive">{photoError}</p>{/if}
			</div>
			{#if !showDeliveryOptions}<div class="border-t" style="border-color: rgba(0, 0, 0, 0.1);"></div>{/if}
		{/if}

		{#if showDeliveryOptions}
			<div class="space-y-2">
				<h3 class="text-lg font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-xl" style="letter-spacing: -0.02em;">
					Votre QR code <span class="text-sm font-normal text-neutral-500">(facultatif)</span>
				</h3>
				{#if $formData.qr_code_url}
					<div class="flex items-center gap-3 rounded-xl border bg-white p-3">
						<img src={$formData.qr_code_url} alt="Votre QR code" class="h-16 w-16 rounded object-contain" />
						<span class="flex-1 text-sm text-neutral-700">QR code ajouté ✓</span>
						<button type="button" class="text-sm font-medium text-neutral-600 underline" on:click={() => ($formData.qr_code_url = '')}>Retirer</button>
					</div>
				{:else}
					<label class="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed bg-white p-4 text-sm text-neutral-600 hover:border-neutral-500" style={`border-color: ${buttonColor};`}>
						<span class="text-2xl" aria-hidden="true">▦</span>
						<span>
							<span class="block font-medium text-neutral-900">{qrUploading ? 'Envoi en cours…' : 'Ajouter mon QR code'}</span>
							<span class="block text-xs">Image PNG ou JPG, par exemple depuis votre espace Souvientoi ou Placemoi</span>
						</span>
						<input bind:this={qrInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="sr-only" disabled={qrUploading} on:change={onQrSelected} />
					</label>
				{/if}
				{#if qrError}<p class="text-sm font-medium text-destructive">{qrError}</p>{/if}
			</div>
			<div class="border-t" style="border-color: rgba(0, 0, 0, 0.1);"></div>
		{/if}

		<div class="space-y-4">
			<h3 class="text-lg font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-xl" style="letter-spacing: -0.02em;">Récapitulatif</h3>
			<div class="space-y-3 rounded-2xl border bg-white p-4 text-sm">
				{#if $formData.photo_url}
					<div class="flex items-center justify-between gap-2">
						<span class="font-semibold text-neutral-700">Photo :</span><span>Ajoutée ✓</span>
					</div>
				{/if}
				{#if $formData.qr_code_url}
					<div class="flex items-center justify-between gap-2">
						<span class="font-semibold text-neutral-700">QR code :</span><span>Ajouté ✓</span>
					</div>
				{/if}
				<div class="border-t pt-3" style="border-color: rgba(0, 0, 0, 0.1);">
					<div class="flex items-center justify-between gap-2 font-semibold" style={`color: ${buttonColor};`}>
						<span>Prix de l'article :</span><span>{formatPrice(totalPrice)}</span>
					</div>
				</div>
			</div>
		</div>

		{#if errorText}<p class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorText}</p>{/if}

		{#if $page.data.shopPause && $page.url.searchParams.get('preview') !== 'true'}
			<div class="rounded-xl bg-[#d9d2d5] px-4 py-3 text-center font-semibold text-[#6f6468]">Commandes fermées{$page.data.shopPause.untilLabel ? ` jusqu'au ${$page.data.shopPause.untilLabel}` : ' pour le moment'}</div>
		{:else if $page.url.searchParams.get('preview') !== 'true'}
			<div class="flex gap-2">
				<Button type="submit" variant="outline" disabled={$submitting} on:click={() => (intent = 'add')} class="flex-1 rounded-xl border" style={outlineStyle}>
					{$submitting && intent === 'add' ? 'Ajout…' : 'Ajouter au panier'}
				</Button>
				<Button type="submit" disabled={$submitting} on:click={() => (intent = 'order')} class="flex-1 rounded-xl" style={buttonStyle}>
					{$submitting && intent === 'order' ? 'Un instant…' : 'Commander'}
				</Button>
			</div>
		{:else}
			<div class="rounded-xl border border-blue-200 bg-blue-50 p-4 text-center text-sm text-blue-800">🔍 Mode prévisualisation - Boutons masqués</div>
		{/if}
	</div>

	{#if openField}
		<div class="fixed inset-0 z-50">
			<button type="button" aria-label="Fermer" class="absolute inset-0 h-full w-full cursor-default bg-black/30" transition:fade={{ duration: 150 }} on:click={closeDrawer}></button>
			<div class="absolute inset-y-0 right-0 flex w-full max-w-[470px] flex-col bg-white shadow-2xl" transition:fly={{ x: 480, duration: 250 }} role="dialog" aria-modal="true" aria-label={openField.label}>
				<div class="flex items-center justify-between gap-4 border-b px-6 py-5 sm:px-7 sm:py-6" style="border-color: rgba(0, 0, 0, 0.08);">
					<h3 class="drawer-title text-[28px] leading-tight text-neutral-900 sm:text-[32px]">{splitLabel(openField.label).name}</h3>
					<button type="button" aria-label="Fermer" class="rounded-full p-1.5 text-neutral-700 hover:bg-neutral-100" on:click={closeDrawer}><X class="h-6 w-6" strokeWidth={1.4} /></button>
				</div>
				<div class="flex-1 overflow-y-auto">
					{#if openField.type === 'quantity-tiers' && freeQtyConfig(openField.options)}
						{@const cfg = freeQtyConfig(openField.options)}
						{#if cfg}
							{@const q = parseInt(String($formData.customization_data?.[openField.id] ?? cfg.min), 10) || cfg.min}
							{@const t = freeQtyTier(cfg, q)}
							<div class="space-y-5 p-6 sm:p-7">
								<p class="text-sm text-neutral-500">Minimum {cfg.min}{cfg.step > 1 ? ` · par ${cfg.step}` : ''}{cfg.max ? ` · maximum ${cfg.max}` : ''}</p>
								<div class="flex flex-wrap items-center gap-4">
									<div class="flex items-center overflow-hidden rounded-xl border" style="border-color: rgba(0,0,0,0.12);">
										<button type="button" aria-label="Moins" class="flex h-12 w-12 items-center justify-center text-2xl disabled:opacity-30" style={`color: #7A4F60; background-color: ${softColor};`} disabled={q <= cfg.min} on:click={() => openField && setValue(openField.id, String(snapQty(cfg, q - cfg.step)))}>−</button>
										<input type="number" inputmode="numeric" min={cfg.min} step={cfg.step} value={q} aria-label="Quantité" class="h-12 w-20 border-0 text-center text-lg font-bold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" on:change={(e) => { const n = snapQty(cfg, parseInt(e.currentTarget.value, 10)); e.currentTarget.value = String(n); openField && setValue(openField.id, String(n)); }} />
										<button type="button" aria-label="Plus" class="flex h-12 w-12 items-center justify-center text-2xl disabled:opacity-30" style={`color: #7A4F60; background-color: ${softColor};`} disabled={!!cfg.max && q + cfg.step > cfg.max} on:click={() => openField && setValue(openField.id, String(snapQty(cfg, q + cfg.step)))}>+</button>
									</div>
									{#if t}<span class="text-[15px]">× <b>{formatEuro(t.unitPrice)}</b> l'unité</span>{/if}
								</div>
								{#if cfg.tiers.length > 1}
									<div class="grid gap-2" style={`grid-template-columns: repeat(${Math.min(cfg.tiers.length, 4)}, minmax(0, 1fr));`}>
										{#each cfg.tiers as tier, i}
											{@const nextQ = cfg.tiers[i + 1]?.quantity}
											{@const on = t?.index === i}
											<div class="rounded-xl border px-2 py-2 text-center text-[12.5px] leading-snug" style={on ? `border-color: ${buttonColor}; background-color: ${softColor}; color: #6B4254; font-weight: 700;` : 'border-color: rgba(0,0,0,0.1);'}>
												{nextQ ? `${tier.quantity} à ${nextQ - 1}` : `${tier.quantity} et +`}<br />{formatEuro(tier.unitPrice)} l'unité
											</div>
										{/each}
									</div>
								{/if}
								{#if t?.next}
									<p class="rounded-xl px-4 py-2.5 text-sm" style={`background-color: ${buttonColor}14; color: #6B4254;`}>🎁 Encore <b>{t.next.quantity - q}</b> pour passer à <b>{formatEuro(t.next.unitPrice)} l'unité</b></p>
								{/if}
								{#if t}
									<div class="flex justify-between border-t pt-3 text-[15px]" style="border-color: rgba(0,0,0,0.08);"><span>Total</span><b>{formatEuro(t.total)}</b></div>
								{/if}
							</div>
						{/if}
					{:else if openField.type === 'quantity-tiers'}
						{#each drawerTiers as row}
							{@const isSel = $formData.customization_data?.[openField.id] === row.label}
							<button type="button" class="flex w-full items-center gap-3 border-b px-6 py-4 text-left text-[15px] sm:px-7 sm:py-5" style={`border-color: rgba(0,0,0,0.06); ${isSel ? `background-color: ${softColor};` : ''}`} on:click={() => openField && setValue(openField.id, row.label)}>
								<span class="flex-1"><span class="text-neutral-900">{row.tier?.quantity}</span> <span class="text-neutral-500">(à {formatEuro(row.tier?.unitPrice || 0)} l'unité)</span></span>
								{#if row.discount > 0}<span class="rounded-full border px-2.5 py-0.5 text-xs" style={`color: #7A4F60; border-color: ${buttonColor}; background-color: ${buttonColor}1f;`}>-{row.discount}%</span>{/if}
								<span class="min-w-[4.5rem] text-right font-semibold text-neutral-900">{formatEuro(row.tier?.total || 0)}</span>
							</button>
						{/each}
					{:else if openField.type === 'single-select' || openField.type === 'multi-select'}
						<div class="space-y-2.5 p-4 sm:p-5">
							{#each openField.options || [] as opt}
								{@const cur = $formData.customization_data?.[openField.id]}
								{@const isSel = openField.type === 'multi-select' ? Array.isArray(cur) && cur.includes(opt.label) : cur === opt.label}
								<button type="button" disabled={!!opt.disabled} aria-disabled={!!opt.disabled} class="flex w-full items-center gap-3 rounded-2xl border px-4 text-left text-[15px] {opt.image_url ? 'py-2.5' : 'py-4'} {opt.disabled ? 'cursor-not-allowed bg-[#f6f4f5] opacity-60' : ''}" style={isSel && !opt.disabled ? `border-color: ${buttonColor}; border-width: 1.5px; background-color: ${buttonColor}12;` : 'border-color: rgba(0,0,0,0.1);'} on:click={() => openField && !opt.disabled && (openField.type === 'multi-select' ? toggleMulti(openField.id, opt.label) : setValue(openField.id, opt.label))}>
									{#if openField.type === 'multi-select'}
										<span class="flex h-5 w-5 flex-none items-center justify-center rounded border" style={isSel ? `background-color: ${buttonColor}; border-color: ${buttonColor}; color: white;` : 'border-color: #cfc6c9;'}>{#if isSel}<Check class="h-3.5 w-3.5" strokeWidth={3} />{/if}</span>
									{/if}
									{#if opt.image_url}
										<img src={opt.image_url} alt={opt.label} class="h-16 w-16 flex-none rounded-xl object-cover sm:h-[72px] sm:w-[72px]" loading="lazy" />
									{/if}
									<span class="min-w-0 flex-1">
										<span class="block font-semibold text-neutral-900">{opt.label}</span>
										{#if opt.description}<span class="mt-0.5 block text-[13px] text-neutral-500">{opt.description}</span>{/if}
									</span>
									{#if opt.disabled}<span class="flex-none rounded-full bg-neutral-200 px-2.5 py-0.5 text-[12px] text-neutral-500">Indisponible pour le moment</span>{:else if opt.price && opt.price > 0}<span class="text-neutral-600">+{formatEuro(opt.price)}</span>{/if}
									{#if isSel && openField.type === 'single-select'}<Check class="h-5 w-5" strokeWidth={2} style={`color: ${buttonColor};`} />{/if}
								</button>
							{/each}
						</div>
					{:else}
						<div class="p-6 sm:p-7">
							{#if openField.type === 'long-text'}
								<Textarea rows={5} placeholder={splitLabel(openField.label).hint || 'Votre réponse'} class="bg-white text-base" bind:value={$formData.customization_data[openField.id]} />
							{:else if openField.type === 'number'}
								<Input type="number" step="1" placeholder={splitLabel(openField.label).hint || 'Votre réponse'} class="bg-white text-base" bind:value={$formData.customization_data[openField.id]} />
							{:else}
								<Input type="text" placeholder={splitLabel(openField.label).hint || 'Votre réponse'} class="bg-white text-base" bind:value={$formData.customization_data[openField.id]} on:keydown={(e) => e.key === 'Enter' && (e.preventDefault(), closeDrawer())} />
							{/if}
						</div>
					{/if}
				</div>
				<div class="border-t px-6 py-4 text-right sm:px-7" style="border-color: rgba(0, 0, 0, 0.08);">
					<button type="button" class="rounded-full px-10 py-3.5 text-[15px] font-semibold" style={buttonStyle} on:click={closeDrawer}>Valider</button>
				</div>
			</div>
		</div>
	{/if}

	{#if added}
		<div class="fixed bottom-4 left-1/2 z-50 w-[92%] max-w-sm -translate-x-1/2 rounded-2xl border bg-white p-4 shadow-xl sm:bottom-auto sm:left-auto sm:right-6 sm:top-24 sm:translate-x-0">
			<p class="font-semibold">✓ Ajouté au panier</p>
			<p class="mt-0.5 text-sm text-neutral-600">{added.name} · {formatPrice(added.price)}</p>
			<div class="mt-3 flex gap-2">
				<button type="button" on:click={() => (added = null)} class="flex-1 rounded-xl border px-3 py-2 text-sm">Continuer</button>
				<a href="/panier" class="flex-1 rounded-xl px-3 py-2 text-center text-sm font-medium" style={buttonStyle}>Voir mon panier</a>
			</div>
		</div>
	{/if}
</form>

<svelte:window on:keydown={(e) => e.key === 'Escape' && openField && closeDrawer()} />

<svelte:head>
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500&display=swap" rel="stylesheet" />
</svelte:head>

<style>
	.drawer-title {
		font-family: 'Cormorant Garamond', Georgia, serif;
		font-weight: 500;
	}
</style>
