<script lang="ts" context="module">
	export type FieldType =
		| 'short-text'
		| 'long-text'
		| 'number'
		| 'single-select'
		| 'multi-select'
		| 'quantity-tiers';

	export interface CustomizationField {
		id: string;
		label: string;
		type: FieldType;
		required: boolean;
		options: Array<{ label: string; price: number; image_url?: string; description?: string; disabled?: boolean }>;
	}

	export interface CustomizationFormBuilderProps {
		fields: CustomizationField[];
		title?: string;
		description?: string;
		containerClass?: string;
		showDragHandle?: boolean;
		isCustomForm?: boolean;
	}
</script>

<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle,
	} from '$lib/components/ui/card';
	import { Plus, Trash2, GripVertical, ImagePlus, X } from 'lucide-svelte';
	import Sortable from 'sortablejs';
	import { tierOf, tierDiscounts, formatEuro, freeQtyConfig, freeQtyDescription } from '$lib/cart/options';

	// Quantité : packs fixes ↔ quantité libre (+ / −)
	function setQtyMode(field: CustomizationField, free: boolean) {
		if (free) {
			const first = field.options[0] || { label: '1', price: 0 };
			const opts = [{ ...first, label: first.label || '1', description: freeQtyDescription(1, null) }, ...field.options.slice(1)];
			updateField(field.id, { options: opts });
		} else {
			updateField(field.id, { options: field.options.map((o) => ({ label: o.label, price: o.price })) });
		}
	}
	function setQtyConf(field: CustomizationField, step: number, max: number | null) {
		const opts = field.options.map((o, i) => (i === 0 ? { ...o, description: freeQtyDescription(step, max) } : o));
		updateField(field.id, { options: opts });
	}

	// Props
	export let fields: CustomizationField[];
	export let title = 'Personnalisation de votre commande';
	export let description =
		'Ajoutez des questions que vos clients devront remplir pour personnaliser leur commande';
	export let containerClass = 'custom-fields-container';
	export let showDragHandle = true;
	export let isCustomForm = false;

	// Events
	const dispatch = createEventDispatcher<{
		fieldsChange: CustomizationField[];
	}>();

	// Types de champs disponibles
	$: fieldTypes = [
		{ value: 'short-text', label: 'Réponse courte' },
		{ value: 'long-text', label: 'Réponse longue' },
		{ value: 'number', label: 'Nombre' },
		{ value: 'single-select', label: 'Choix unique' },
		{ value: 'multi-select', label: 'Choix multiples' },
		// Prix dégressifs : seulement pour les articles (pas pour les demandes personnalisées)
		...(isCustomForm ? [] : [{ value: 'quantity-tiers', label: 'Quantité (packs ou + / −)' }]),
	];

	// Fonctions de gestion des champs
	function addField() {
		const newFields = [
			...fields,
			{
				id: crypto.randomUUID(),
				label: '',
				type: 'short-text' as FieldType,
				required: false,
				options: [],
			},
		];
		dispatch('fieldsChange', newFields);
	}

	function removeField(fieldId: string) {
		const newFields = fields.filter((field) => field.id !== fieldId);
		dispatch('fieldsChange', newFields);
	}

	function updateField(fieldId: string, updates: Partial<CustomizationField>) {
		const newFields = fields.map((field) =>
			field.id === fieldId ? { ...field, ...updates } : field,
		);
		dispatch('fieldsChange', newFields);
	}

	function addOption(fieldId: string) {
		const newFields = fields.map((field) =>
			field.id === fieldId
				? {
						...field,
						options: [
							...field.options,
							field.type === 'quantity-tiers'
								? {
										// Palier suivant proposé : dernière quantité + 10, même prix à l'unité
										label: String((parseInt(field.options[field.options.length - 1]?.label, 10) || 0) + 10),
										price: field.options[field.options.length - 1]?.price || 0,
									}
								: { label: '', price: 0 },
						],
					}
				: field,
		);
		dispatch('fieldsChange', newFields);
	}

	function removeOption(fieldId: string, optionIndex: number) {
		const newFields = fields.map((field) =>
			field.id === fieldId
				? {
						...field,
						options: field.options.filter((_, index) => index !== optionIndex),
					}
				: field,
		);
		dispatch('fieldsChange', newFields);
	}

	function updateOption(
		fieldId: string,
		optionIndex: number,
		updates: { label?: string; price?: number; image_url?: string; description?: string; disabled?: boolean },
	) {
		const newFields = fields.map((field) =>
			field.id === fieldId
				? {
						...field,
						options: field.options.map((option, index) =>
							index === optionIndex ? { ...option, ...updates } : option,
						),
					}
				: field,
		);
		dispatch('fieldsChange', newFields);
	}

	// Photo d'un choix : envoi puis enregistrement de l'adresse dans le choix
	let uploadingKey = '';
	let uploadError = '';
	async function uploadOptionImage(fieldId: string, optionIndex: number, event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		uploadError = '';
		uploadingKey = `${fieldId}-${optionIndex}`;
		try {
			const body = new FormData();
			body.set('file', file);
			const res = await fetch('/api/upload-option-image', { method: 'POST', body });
			const result = await res.json().catch(() => ({}));
			if (!res.ok || !result.url) throw new Error(result.error || "L'envoi a échoué, réessayez.");
			updateOption(fieldId, optionIndex, { image_url: result.url });
		} catch (e) {
			uploadError = e instanceof Error ? e.message : "L'envoi a échoué, réessayez.";
		} finally {
			uploadingKey = '';
			input.value = '';
		}
	}

	function updateFieldType(fieldId: string, newType: string) {
		const validTypes: FieldType[] = [
			'short-text',
			'long-text',
			'number',
			'single-select',
			'multi-select',
			'quantity-tiers',
		];
		if (validTypes.includes(newType as FieldType)) {
			const updates: Partial<CustomizationField> = {
				type: newType as FieldType,
			};

			// Si c'est un type de sélection, s'assurer qu'il y a des options
			if (newType === 'single-select' || newType === 'multi-select') {
				updates.options = [
					{ label: '', price: 0 },
					{ label: '', price: 0 },
				];
			}

			if (newType === 'quantity-tiers') {
				updates.options = [
					{ label: '10', price: 0 },
					{ label: '20', price: 0 },
				];
			}

			updateField(fieldId, updates);
		}
	}

	// Fonction pour initialiser le drag & drop
	function initializeSortable() {
		// Vérifier que document existe (côté client uniquement)
		if (typeof document === 'undefined') return;

		const container = document.querySelector(`.${containerClass}`);
		if (container && container instanceof HTMLElement && fields.length > 1) {
			Sortable.create(container, {
				animation: 150,
				ghostClass: 'sortable-ghost',
				chosenClass: 'sortable-chosen',
				dragClass: 'sortable-drag',
				handle: '.cursor-grab',
				preventOnFilter: false,
				filter: 'input, textarea, select, button, [contenteditable]',
				onEnd: function (evt) {
					const oldIndex = evt.oldIndex;
					const newIndex = evt.newIndex;

					if (
						typeof oldIndex === 'number' &&
						typeof newIndex === 'number' &&
						oldIndex !== newIndex
					) {
						const reorderedFields = [...fields];
						const [movedField] = reorderedFields.splice(oldIndex, 1);
						reorderedFields.splice(newIndex, 0, movedField);

						const updatedFields = reorderedFields.map((field, index) => ({
							...field,
							order: index + 1,
						}));
						dispatch('fieldsChange', updatedFields);
					}
				},
			});
		}
	}

	// Initialiser le drag & drop quand les champs changent
	$: if (fields.length > 1) {
		setTimeout(initializeSortable, 0);
	}
</script>

<Card>
	<CardHeader>
		<CardTitle>{title}</CardTitle>
		<CardDescription>{description}</CardDescription>
	</CardHeader>
	<CardContent>
		{#if fields.length === 0}
			<div class="py-8 text-center">
				<p class="mb-4 text-muted-foreground">
					Aucune question ajoutée pour le moment
				</p>
				<Button type="button" variant="outline" on:click={addField}>
					<Plus class="mr-2 h-4 w-4" />
					Ajouter une question
				</Button>
			</div>
		{:else}
			<div class="{containerClass} space-y-6">
				{#each fields as field, index (field.id)}
					<div class="space-y-4 rounded-lg border bg-gray-50 p-4">
						<div class="flex items-center justify-between">
							<div class="flex items-center gap-2">
								{#if showDragHandle && fields.length > 1}
									<div class="cursor-grab active:cursor-grabbing">
										<GripVertical class="h-4 w-4 text-gray-400" />
									</div>
								{/if}
								<h4 class="font-medium">Question {index + 1}</h4>
							</div>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								on:click={() => removeField(field.id)}
							>
								<Trash2 class="h-4 w-4" />
							</Button>
						</div>

						<!-- Label du champ -->
						<div>
							<label class="mb-2 block text-sm font-medium">
								Question à poser *
							</label>
							<input
								type="text"
								maxlength="100"
								value={field.label}
								on:input={(e) =>
									updateField(field.id, { label: e.currentTarget.value })}
								placeholder="Ex: Quelle couleur de glaçage souhaitez-vous ?"
								class="w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 {field.label.trim() ===
								''
									? 'border-red-500 focus:ring-red-500'
									: 'border-gray-300'}"
							/>
							<div class="mt-1 text-xs text-gray-500">
								<span>{field.label.length}/100 caractères</span>
							</div>
							{#if field.label.trim() === ''}
								<p class="mt-1 text-sm text-red-600">
									⚠️ La question est obligatoire
								</p>
							{/if}
						</div>

						<!-- Type de champ -->
						<div>
							<label class="mb-2 block text-sm font-medium">
								Type de réponse attendue *
							</label>
							<select
								value={field.type}
								on:change={(e) =>
									updateFieldType(field.id, e.currentTarget.value)}
								class="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
							>
								{#each fieldTypes as type}
									<option value={type.value}>{type.label}</option>
								{/each}
							</select>
						</div>

						<!-- Champ obligatoire -->
						<div class="flex items-center space-x-2">
							<input
								type="checkbox"
								id={`required-${field.id}`}
								checked={field.required}
								on:change={(e) =>
									updateField(field.id, {
										required: e.currentTarget.checked,
									})}
								class="rounded border-gray-300"
							/>
							<label for={`required-${field.id}`} class="text-sm">
								Réponse obligatoire
							</label>
						</div>

						<!-- Paliers pour « Quantité avec prix dégressifs » -->
						{#if field.type === 'quantity-tiers'}
							{@const freeCfg = freeQtyConfig(field.options)}
							<div class="grid grid-cols-2 gap-2">
								<button type="button" class="rounded-xl border-2 px-3 py-2 text-left text-sm {freeCfg ? 'border-gray-200' : 'border-[#7A4F60] bg-[#FBF6F8]'}" on:click={() => setQtyMode(field, false)}>
									<b class="block">Packs fixes</b><span class="text-xs text-gray-500">Le client choisit un pack (20, 50, 100…)</span>
								</button>
								<button type="button" class="rounded-xl border-2 px-3 py-2 text-left text-sm {freeCfg ? 'border-[#7A4F60] bg-[#FBF6F8]' : 'border-gray-200'}" on:click={() => setQtyMode(field, true)}>
									<b class="block">Quantité libre (+ / −)</b><span class="text-xs text-gray-500">Le client tape le nombre qu'il veut</span>
								</button>
							</div>
						{/if}
						{#if field.type === 'quantity-tiers' && freeQtyConfig(field.options)}
							{@const cfg = freeQtyConfig(field.options)}
							{@const discounts = tierDiscounts(field.options)}
							<div class="space-y-3">
								<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
									<label class="text-sm">
										<span class="mb-1 block font-medium">Minimum</span>
										<input type="number" min="1" step="1" value={field.options[0]?.label} on:input={(e) => updateOption(field.id, 0, { label: String(parseInt(e.currentTarget.value, 10) || '') })} class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
									</label>
									<label class="text-sm">
										<span class="mb-1 block font-medium">Prix à l'unité (€)</span>
										<input type="number" min="0" step="0.01" value={field.options[0]?.price} on:input={(e) => updateOption(field.id, 0, { price: parseFloat(e.currentTarget.value) || 0 })} class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
									</label>
									<label class="text-sm">
										<span class="mb-1 block font-medium">Par lots de</span>
										<input type="number" min="1" step="1" value={cfg?.step || 1} on:input={(e) => setQtyConf(field, parseInt(e.currentTarget.value, 10) || 1, cfg?.max || null)} class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
									</label>
									<label class="text-sm">
										<span class="mb-1 block font-medium">Maximum <span class="font-normal text-gray-400">(facultatif)</span></span>
										<input type="number" min="0" step="1" value={cfg?.max || ''} placeholder="aucun" on:input={(e) => setQtyConf(field, cfg?.step || 1, parseInt(e.currentTarget.value, 10) || null)} class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
									</label>
								</div>
								<p class="text-xs text-gray-500">« Par lots de 5 » : le client peut commander {field.options[0]?.label || 10}, {(parseInt(field.options[0]?.label, 10) || 10) + 5}, {(parseInt(field.options[0]?.label, 10) || 10) + 10}… Laisse 1 pour n'importe quel nombre.</p>
								<label class="text-sm font-medium">Remises par quantité <span class="font-normal text-gray-400">(facultatif)</span></label>
								{#if field.options.length > 1}
									<div class="hidden grid-cols-[1fr_1fr_0.7fr_2rem] gap-2 px-1 text-xs text-gray-500 sm:grid">
										<span>À partir de</span><span>Prix à l'unité (€)</span><span>Remise</span><span></span>
									</div>
								{/if}
								{#each field.options as option, optionIndex}
									{#if optionIndex > 0}
										{@const tier = tierOf(option)}
										<div class="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1fr_1fr_0.7fr_2rem]">
											<input type="number" min="1" step="1" value={option.label} on:input={(e) => updateOption(field.id, optionIndex, { label: String(parseInt(e.currentTarget.value, 10) || '') })} placeholder="Ex : 50" aria-label="À partir de" class="w-full rounded-md border px-3 py-2 text-sm {tier ? 'border-gray-300' : 'border-red-500'}" />
											<input type="number" min="0" step="0.01" value={option.price} on:input={(e) => updateOption(field.id, optionIndex, { price: parseFloat(e.currentTarget.value) || 0 })} placeholder="Ex : 2.20" aria-label="Prix à l'unité" class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
											<span class="text-sm text-gray-500">{discounts[optionIndex] ? `-${discounts[optionIndex]} %` : '—'}</span>
											<Button type="button" variant="ghost" size="sm" on:click={() => removeOption(field.id, optionIndex)} class="h-8 w-8 p-0"><Trash2 class="h-3 w-3" /></Button>
										</div>
									{/if}
								{/each}
								<Button type="button" variant="outline" size="sm" on:click={() => addOption(field.id)}>
									<Plus class="mr-1 h-3 w-3" />
									Ajouter une remise
								</Button>
								<p class="rounded-md bg-pink-50 px-3 py-2 text-xs text-gray-600">
									Le client choisit sa quantité avec + / −. Le prix = quantité × prix à l'unité du palier atteint (le prix de base de l'article ne compte plus).
									Sans remise : le même prix à l'unité pour toutes les quantités.
								</p>
							</div>
						{:else if field.type === 'quantity-tiers'}
							{@const discounts = tierDiscounts(field.options)}
							<div class="space-y-3">
								<label class="text-sm font-medium">Paliers de quantité</label>
								<div class="hidden grid-cols-[1fr_1fr_1fr_0.7fr_2rem] gap-2 px-1 text-xs text-gray-500 sm:grid">
									<span>Quantité</span><span>Prix à l'unité (€)</span><span>Total</span><span>Remise</span><span></span>
								</div>
								{#each field.options as option, optionIndex}
									{@const tier = tierOf(option)}
									<div class="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1fr_1fr_1fr_0.7fr_2rem]">
										<input
											type="number"
											min="1"
											step="1"
											value={option.label}
											on:input={(e) => updateOption(field.id, optionIndex, { label: String(parseInt(e.currentTarget.value, 10) || '') })}
											placeholder="Ex : 20"
											aria-label="Quantité"
											class="w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 {tier ? 'border-gray-300' : 'border-red-500'}"
										/>
										<input
											type="number"
											min="0"
											step="0.01"
											value={option.price}
											on:input={(e) => updateOption(field.id, optionIndex, { price: parseFloat(e.currentTarget.value) || 0 })}
											placeholder="Ex : 3.10"
											aria-label="Prix à l'unité"
											class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
										/>
										<span class="text-sm text-gray-500">{tier ? formatEuro(tier.total) : '—'}</span>
										<span class="text-sm text-gray-500">{discounts[optionIndex] ? `-${discounts[optionIndex]} %` : '—'}</span>
										<Button type="button" variant="ghost" size="sm" on:click={() => removeOption(field.id, optionIndex)} class="h-8 w-8 p-0">
											<Trash2 class="h-3 w-3" />
										</Button>
									</div>
								{/each}
								<Button type="button" variant="outline" size="sm" on:click={() => addOption(field.id)}>
									<Plus class="mr-1 h-3 w-3" />
									Ajouter un palier
								</Button>
								<p class="rounded-md bg-pink-50 px-3 py-2 text-xs text-gray-600">
									Tu tapes seulement la quantité et le prix à l'unité : le total et la remise se calculent tout seuls.
									Le prix payé par le client = quantité × prix à l'unité (le prix de base de l'article ne compte plus).
								</p>
								{#if field.options.length < 2}
									<p class="text-sm text-red-600">⚠️ Il faut au moins 2 paliers</p>
								{/if}
							</div>
						{/if}

						<!-- Options pour les champs de sélection -->
						{#if field.type === 'single-select' || field.type === 'multi-select'}
							<div class="space-y-3">
								<div class="space-y-2">
									<label class="text-sm font-medium">Choix proposés</label>
								</div>

								<div class="space-y-2">
									{#each field.options as option, optionIndex}
										<div
											class="flex flex-col gap-2 sm:flex-row sm:items-start"
										>
											{#if !isCustomForm}
												<!-- Photo du choix (facultative) -->
												{#if option.image_url}
													<div class="relative h-[62px] w-[62px] flex-none">
														<img src={option.image_url} alt={option.label} class="h-full w-full rounded-lg border object-cover" />
														<button type="button" title="Retirer la photo" class="absolute -right-2 -top-2 rounded-full border bg-white p-0.5 shadow" on:click={() => updateOption(field.id, optionIndex, { image_url: undefined })}><X class="h-3.5 w-3.5" /></button>
													</div>
												{:else}
													<label class="flex h-[62px] w-[62px] flex-none cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-gray-300 text-[11px] text-gray-500 hover:border-gray-500" title="Ajouter une photo à ce choix (facultatif)">
														{#if uploadingKey === `${field.id}-${optionIndex}`}
															<span>Envoi…</span>
														{:else}
															<ImagePlus class="mb-0.5 h-4 w-4" />
															<span>Photo</span>
														{/if}
														<input type="file" accept="image/*" class="sr-only" disabled={!!uploadingKey} on:change={(e) => uploadOptionImage(field.id, optionIndex, e)} />
													</label>
												{/if}
											{/if}
											<div class="flex-1">
												<input
													type="text"
													maxlength="50"
													value={option.label}
													on:input={(e) =>
														updateOption(field.id, optionIndex, {
															label: e.currentTarget.value,
														})}
													placeholder="Ex: Rouge, Blanc, Chocolat..."
													class="w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 {option.label.trim() ===
													''
														? 'border-red-500 focus:ring-red-500'
														: 'border-gray-300'}"
												/>
												<div class="mt-1 text-xs text-gray-500">
													<span>{option.label.length}/50 caractères</span>
												</div>
												{#if option.label.trim() === ''}
													<p class="mt-1 text-xs text-red-600">
														⚠️ Le choix est obligatoire
													</p>
												{/if}
												{#if !isCustomForm}
													<input
														type="text"
														maxlength="80"
														value={option.description || ''}
														on:input={(e) => updateOption(field.id, optionIndex, { description: e.currentTarget.value.trim() ? e.currentTarget.value : undefined })}
														placeholder="Petite phrase sous le choix (facultatif) — ex : Carte de table · nude"
														class="mt-1.5 w-full rounded-md border border-gray-200 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
													/>
																									<label class="mt-1.5 inline-flex cursor-pointer items-center gap-2 text-xs text-gray-600">
														<input type="checkbox" checked={!!option.disabled} on:change={(e) => updateOption(field.id, optionIndex, { disabled: e.currentTarget.checked ? true : undefined })} class="h-3.5 w-3.5" />
														Indisponible <span class="text-gray-400">(visible mais grisé pour le client)</span>
													</label>
												{/if}
											</div>
											<div class="flex items-center gap-2">
												{#if !isCustomForm}
													<div class="flex items-center gap-1">
														<input
															type="number"
															value={option.price}
															on:input={(e) =>
																updateOption(field.id, optionIndex, {
																	price: parseFloat(e.currentTarget.value) || 0,
																})}
															placeholder="Prix"
															min="0"
															step="1"
															class="w-20 rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
														/>
														<span class="text-sm text-muted-foreground">€</span>
													</div>
												{/if}
												<Button
													type="button"
													variant="ghost"
													size="sm"
													on:click={() => removeOption(field.id, optionIndex)}
													class="h-8 w-8 p-0"
												>
													<Trash2 class="h-3 w-3" />
												</Button>
											</div>
										</div>
									{/each}
								</div>

								{#if uploadError}<p class="text-sm text-red-600">{uploadError}</p>{/if}
								<!-- Bouton pour ajouter une option (toujours visible) -->
								<Button
									type="button"
									variant="outline"
									size="sm"
									class={field.options.length < 2
										? 'border-red-500 text-red-600 hover:bg-red-50'
										: ''}
									on:click={() => addOption(field.id)}
								>
									<Plus class="mr-1 h-3 w-3" />
									Ajouter un choix
								</Button>

								{#if field.options.length < 2}
									<p class="text-sm text-red-600">
										⚠️ Il faut au moins 2 choix pour ce type de question
									</p>
								{/if}
							</div>
						{/if}
					</div>
				{/each}

				<!-- Bouton pour ajouter un nouveau champ -->
				<div class="pt-4">
					<Button type="button" variant="outline" on:click={addField}>
						<Plus class="mr-2 h-4 w-4" />
						Ajouter une question
					</Button>
				</div>
			</div>
		{/if}
	</CardContent>
</Card>
