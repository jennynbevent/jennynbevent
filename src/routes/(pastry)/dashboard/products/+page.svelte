<script lang="ts">
	import { enhance } from '$app/forms';
	import { AVAILABILITY_OPTIONS } from '$lib/utils/availability';
	import { stockState } from '$lib/stock/shared';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { writable } from 'svelte/store';
	import CategoryForm from './category-form.svelte';
	import { Button } from '$lib/components/ui/button';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle,
	} from '$lib/components/ui/card';
	import { Badge } from '$lib/components/ui/badge';
	import { Alert, AlertDescription } from '$lib/components/ui/alert';
	import { Switch } from '$lib/components/ui/switch';
	import {
		Plus,
		Trash2,
		Copy,
		Edit,
		Eye,
		Crown,
		Check,
		X,
		Pencil,
	} from 'lucide-svelte';

	// Données de la page
	$: ({ products, categories, currentProductCount, permissions, shopSlug } =
		$page.data);

	// Calculer si la limite est atteinte et les informations de limite
	$: isLimitReached =
		permissions.productLimit && currentProductCount >= permissions.productLimit;
	$: showLimitInfo =
		permissions.plan === 'free' || permissions.plan === 'basic';
	$: productLimit = permissions.productLimit || 0;

	// Store local pour les catégories (permet la mise à jour de l'interface)
	const localCategories = writable(categories || []);

	// Synchroniser le store local avec les données de la page
	$: if (categories) {
		localCategories.set(categories);
	}

	// État du filtre
	let selectedCategory: string | null = null;
	let filteredProducts = products;

	// État pour l'ajout de catégorie
	let isAddingCategory = false;

	// État pour l'édition de catégorie
	let editingCategoryId: string | null = null;
	let editingCategoryName = '';
	let editingCategoryDescription = '';

	// État pour la confirmation de suppression
	let confirmingDeleteId: string | null = null;

	// Articles suivis en stock bas ou en rupture
	$: lowStock = (products || []).filter((p: any) => p.track_stock && p.is_active !== false && Number(p.stock_quantity) <= Number(p.stock_alert ?? 3));

	// Filtrer les produits quand la catégorie change
	$: filteredProducts =
		selectedCategory === null
			? products
			: products.filter(
					(product: (typeof products)[0]) =>
						product.category_id === selectedCategory,
				);
	$: form = page.form;

	// Messages d'erreur/succès
	$: errorMessage = form?.error;
	$: successMessage = form?.message;

	// Fonction pour formater le prix
	function formatPrice(price: number): string {
		return new Intl.NumberFormat('fr-FR', {
			style: 'currency',
			currency: 'EUR',
		}).format(price);
	}

	// Fonction pour tronquer le texte
	function truncateText(text: string, maxLength: number = 100): string {
		if (!text) return '';
		if (text.length <= maxLength) return text;
		return text.substring(0, maxLength) + '...';
	}

	// Fonction pour rediriger vers la création
	function goToNewProduct() {
		goto('/dashboard/products/new');
	}

	// Fonction pour rediriger vers la vue d'un produit
	function viewProduct(productId: string) {
		// Rediriger vers la page publique du produit avec le mode preview
		if (shopSlug) {
			goto(`/product/${productId}?preview=true`);
		}
	}

	// Fonction pour rediriger vers l'édition d'un produit
	function editProduct(productId: string) {
		goto(`/dashboard/products/${productId}`);
	}

	// Fonction de suppression de catégorie avec mise à jour instantanée
	async function handleCategoryDelete(categoryId: string) {
		const formData = new FormData();
		formData.append('categoryId', categoryId);
		// ✅ OPTIMISÉ : Passer shopId et shopSlug pour éviter getShopIdAndSlug
		formData.append('shopId', permissions.shopId);
		formData.append('shopSlug', shopSlug);

		try {
			const response = await fetch('?/deleteCategory', {
				method: 'POST',
				body: formData,
			});

			if (response.ok) {
				// Mise à jour instantanée !
				localCategories.update((cats: any[]) =>
					cats.filter((cat: any) => cat.id !== categoryId),
				);
				confirmingDeleteId = null;
			}
		} catch (error) {}
	}

	// Fonctions pour l'ajout de catégorie
	function startAddingCategory() {
		isAddingCategory = true;
	}

	// Fonctions pour l'édition de catégorie
	function startEditingCategory(categoryId: string, categoryName: string, categoryDescription = '') {
		editingCategoryId = categoryId;
		editingCategoryName = categoryName;
		editingCategoryDescription = categoryDescription;
	}

	// Fonctions pour la confirmation de suppression
	function startDeleteConfirmation(productId: string) {
		confirmingDeleteId = productId;
	}

	function cancelDeleteConfirmation() {
		confirmingDeleteId = null;
	}
</script>

<svelte:head>
	<title>Mes Articles - Jennynbevent</title>
</svelte:head>

<div class="container mx-auto space-y-6 p-3 md:p-6">
	<!-- En-tête avec informations du plan -->
	<div
		class="flex flex-col space-y-4 sm:flex-row sm:items-center sm:justify-between sm:space-y-0"
	>
		<div>
			<h1 class="text-3xl font-bold">Mes Articles</h1>
			<p class="text-muted-foreground">Gérez votre catalogue d'articles</p>
			{#if showLimitInfo && productLimit > 0}
				{#if permissions.plan === 'free'}
					<!-- Plan gratuit : afficher le message de souscription -->
					<p class="mt-1 text-xs text-[#BC90A5]">
						{currentProductCount}/{productLimit} articles,
						<a
							href="/subscription"
							class="underline transition-colors hover:text-[#BE85A5]"
						>
							souscrivez à un plan
						</a>
						{' '}pour augmenter la limite
					</p>
				{:else}
					<!-- Plan avec limite (Starter) : afficher juste X/Y -->
					<p class="mt-1 text-xs text-[#BC90A5]">
						{currentProductCount}/{productLimit} articles
					</p>
				{/if}
			{/if}
		</div>

		<div
			class="flex flex-col space-y-2 sm:flex-row sm:items-center sm:gap-4 sm:space-y-0"
		>
			<!-- Bouton d'ajout -->
			<Button
				on:click={goToNewProduct}
				class="w-full sm:w-auto"
				disabled={isLimitReached}
			>
				<Plus class="mr-2 h-4 w-4" />
				Ajouter un article
			</Button>
		</div>
	</div>

	<!-- Messages d'erreur/succès -->
	{#if errorMessage}
		<Alert variant="destructive">
			<AlertDescription>{errorMessage}</AlertDescription>
		</Alert>
	{/if}

	{#if successMessage}
		<Alert>
			<AlertDescription>{successMessage}</AlertDescription>
		</Alert>
	{/if}

	<!-- Section de filtres -->
	<div class="space-y-4">
		<div class="overflow-x-auto">
			<div class="flex min-w-max gap-2 py-2 pb-4">
				<!-- Filtre "Tout" -->
				<Button
					variant={selectedCategory === null ? 'default' : 'outline'}
					size="sm"
					on:click={() => (selectedCategory = null)}
					class="whitespace-nowrap"
				>
					Tout
				</Button>

				<!-- Filtres par catégorie -->
				{#each $localCategories as category}
					{#if editingCategoryId === category.id}
						<!-- Interface d'édition de catégorie -->
						<div class="flex items-center gap-1">
							<CategoryForm
								data={$page.data.updateCategoryForm}
								isEditing={true}
								editingCategoryId={category.id}
								{editingCategoryName}
								{editingCategoryDescription}
								showDeleteButton={true}
								onSuccess={() => {
									editingCategoryId = null;
									editingCategoryName = '';
									// Mise à jour instantanée via le store local
									// TODO: Rafraîchir les données depuis le serveur
								}}
								onCancel={() => {
									editingCategoryId = null;
									editingCategoryName = '';
								}}
								onDelete={handleCategoryDelete}
							/>
						</div>
					{:else}
						<!-- Bouton de catégorie avec icône d'édition -->
						<Button
							variant={selectedCategory === category.id ? 'default' : 'outline'}
							size="sm"
							on:click={() => (selectedCategory = category.id)}
							class="group relative whitespace-nowrap pr-8"
						>
							{category.name}
							<Button
								variant="ghost"
								size="sm"
								class="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 p-0 opacity-60 hover:opacity-100"
								on:click={(e) => {
									e.stopPropagation();
									startEditingCategory(category.id, category.name, category.description ?? '');
								}}
								title="Modifier la catégorie"
							>
								<Pencil class="h-3 w-3" />
							</Button>
						</Button>
					{/if}
				{/each}

				<!-- Interface d'ajout de catégorie -->
				{#if isAddingCategory}
					<div class="flex flex-col gap-2">
						<CategoryForm
							data={$page.data.createCategoryForm}
							isEditing={false}
							onSuccess={() => {
								isAddingCategory = false;
								// TODO: Mettre à jour la liste des catégories sans reload
							}}
							onCancel={() => {
								isAddingCategory = false;
							}}
						/>
					</div>
				{:else}
					<Button
						variant="outline"
						size="sm"
						class="whitespace-nowrap border-dashed"
						on:click={startAddingCategory}
					>
						<Plus class="mr-1 h-3 w-3" />
						Ajouter une catégorie
					</Button>
				{/if}
			</div>
		</div>
	</div>

	<!-- Alerte stock -->
	{#if lowStock.length > 0}
		<div class="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
			<span>⚠️</span>
			<span>
				<b>{lowStock.length} article{lowStock.length > 1 ? 's' : ''} bientôt épuisé{lowStock.length > 1 ? 's' : ''}</b> ·
				{lowStock.map((p) => `${p.name} (${p.stock_quantity})`).join(', ')}
			</span>
		</div>
	{/if}

	<!-- Liste des articles -->
	<div class="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
		{#if filteredProducts && filteredProducts.length > 0}
			{#each filteredProducts as product}
				<Card class={product.is_active ? '' : 'bg-muted/50'}>
					<CardHeader>
						<div class="flex items-start gap-4">
							<!-- Colonne image à gauche -->
							<div class="flex-shrink-0">
								{#if product.image_url}
									<img
										src={product.image_url}
										alt={product.name}
										class="h-20 w-20 rounded-lg border border-border object-cover"
									/>
								{:else}
									<div
										class="flex h-20 w-20 items-center justify-center rounded-lg border border-border bg-muted"
									>
										<span class="text-2xl text-muted-foreground">🎂</span>
									</div>
								{/if}
							</div>

							<!-- Colonne contenu à droite -->
							<div class="min-w-0 flex-1">
								<div class="flex items-start justify-between">
									<div class="min-w-0 flex-1">
										<CardTitle class="text-lg">{product.name}</CardTitle>
										<CardDescription class="mt-1">
											{truncateText(
												product.description || 'Aucune description',
												45,
											)}
										</CardDescription>
									</div>

									<span
										class="ml-2 flex-shrink-0 text-sm text-muted-foreground"
									>
										{formatPrice(product.base_price)}
									</span>
								</div>
							</div>
						</div>
					</CardHeader>

					<CardContent>
						<div class="space-y-3">
							<div class="flex items-center justify-start">
								<Badge variant="outline">
									{product.category?.name || 'Général'}
								</Badge>
								{#if product.track_stock}
									{@const st = stockState({ track: true, quantity: product.stock_quantity, alert: product.stock_alert })}
									<span
										class="ml-2 rounded-full px-2.5 py-0.5 text-xs font-semibold {st === 'out'
											? 'bg-red-100 text-red-700'
											: st === 'low'
												? 'bg-amber-100 text-amber-800'
												: 'bg-green-100 text-green-800'}"
									>
										{st === 'out' ? 'Rupture · 0' : st === 'low' ? `Stock bas · ${product.stock_quantity}` : `En stock · ${product.stock_quantity}`}
									</span>
								{:else if product.booking_type !== 'reservation'}
									<span class="ml-2 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-500">Sur commande</span>
								{/if}
							</div>

							<!-- Disponibilité en boutique -->
							<select
								class="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
								value={product.availability || 'available'}
								title="Disponibilité en boutique"
								on:change={async (e) => {
									const previous = product.availability || 'available';
									const value = e.currentTarget.value;
									product.availability = value;
									try {
										const fd = new FormData();
										fd.append('productId', product.id);
										fd.append('shopId', permissions.shopId);
										fd.append('availability', value);
										const res = await fetch('?/setAvailability', { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
										const out = await res.json().catch(() => null);
										if (!res.ok || out?.type !== 'success') product.availability = previous;
									} catch {
										product.availability = previous;
									}
								}}
							>
								{#each AVAILABILITY_OPTIONS as opt}
									<option value={opt.id}>{opt.label}</option>
								{/each}
							</select>

							<!-- Menu d'actions -->
							<div class="flex gap-1">
								<!-- Toggle d'activation -->
								<div class="mr-2 flex items-center">
									<Switch
										id={`active-${product.id}`}
										checked={product.is_active}
										on:change={async (event) => {
											const checked = event.detail;
											// Mise à jour optimiste immédiate
											product.is_active = checked;

											try {
												// Envoi de la requête au serveur
												const formData = new FormData();
												formData.append('productId', product.id);
												formData.append('isActive', checked.toString());
												// ✅ OPTIMISÉ : Passer shopId et shopSlug pour éviter getShopIdAndSlug
												formData.append('shopId', permissions.shopId);
												formData.append('shopSlug', shopSlug);

												const response = await fetch('?/toggleProductActive', {
													method: 'POST',
													body: formData,
												});

												if (!response.ok) {
													// En cas d'erreur, remettre l'état précédent
													product.is_active = !checked;
												}
											} catch (error) {
												// En cas d'erreur, remettre l'état précédent
												product.is_active = !checked;
											}
										}}
									/>
								</div>
								<!-- Bouton Voir -->
								<Button
									variant="ghost"
									size="sm"
									on:click={() => viewProduct(product.id)}
									title="Voir l'article"
									disabled={!product.is_active}
									class={!product.is_active
										? 'cursor-not-allowed opacity-50'
										: ''}
								>
									<Eye class="h-4 w-4" />
								</Button>

								<!-- Bouton Modifier -->
								<Button
									variant="ghost"
									size="sm"
									on:click={() => editProduct(product.id)}
									title="Modifier l'article"
								>
									<Edit class="h-4 w-4" />
								</Button>

								<!-- Bouton Dupliquer -->
								<form
									method="POST"
									action="?/duplicateProduct"
									use:enhance={() => {
										return async ({ result }) => {
											if (result.type === 'success') {
												window.location.reload();
											}
										};
									}}
								>
									<input type="hidden" name="productId" value={product.id} />
									<!-- ✅ OPTIMISÉ : Passer shopId et shopSlug pour éviter getShopIdAndSlug -->
									<input
										type="hidden"
										name="shopId"
										value={permissions.shopId}
									/>
									<input type="hidden" name="shopSlug" value={shopSlug} />
									<Button
										type="submit"
										variant="ghost"
										size="sm"
										title={isLimitReached
											? 'Limite d\'articles atteinte'
											: 'Dupliquer l\'article'}
										disabled={isLimitReached}
									>
										<Copy class="h-4 w-4" />
									</Button>
								</form>

								<!-- Bouton Supprimer avec confirmation -->
								{#if confirmingDeleteId === product.id}
									<form
										method="POST"
										action="?/deleteProduct"
										use:enhance={() => {
											return async ({ result }) => {
												if (result.type === 'success') {
													confirmingDeleteId = null;
													window.location.reload();
												}
											};
										}}
									>
										<input type="hidden" name="productId" value={product.id} />
										<!-- ✅ OPTIMISÉ : Passer shopId et shopSlug pour éviter getShopIdAndSlug -->
										<input
											type="hidden"
											name="shopId"
											value={permissions.shopId}
										/>
										<input type="hidden" name="shopSlug" value={shopSlug} />
										<Button
											type="submit"
											variant="ghost"
											size="sm"
											class="bg-red-600 text-white hover:bg-red-700 hover:text-white"
											title="Confirmer la suppression"
										>
											<Check class="h-4 w-4" />
										</Button>
									</form>
									<Button
										type="button"
										variant="ghost"
										size="sm"
										on:click={cancelDeleteConfirmation}
										title="Annuler la suppression"
									>
										<X class="h-4 w-4" />
									</Button>
								{:else}
									<Button
										type="button"
										variant="ghost"
										size="sm"
										class="text-red-600 hover:bg-red-50 hover:text-red-700"
										on:click={() => startDeleteConfirmation(product.id)}
										title="Supprimer l'article"
									>
										<Trash2 class="h-4 w-4" />
									</Button>
								{/if}
							</div>
						</div>
					</CardContent>
				</Card>
			{/each}
		{:else}
			<div class="col-span-full">
				<Card>
					<CardContent class="flex flex-col items-center justify-center py-12">
						<div class="text-center">
							<div
								class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100"
							>
								<Plus class="h-8 w-8 text-gray-400" />
							</div>
							<h3 class="mb-2 text-lg font-medium">Aucun article</h3>
							<p class="mb-4 text-muted-foreground">
								Commencez par ajouter votre premier article à votre catalogue.
							</p>
							<Button on:click={goToNewProduct} disabled={isLimitReached}>
								<Plus class="mr-2 h-4 w-4" />
								Ajouter un article
							</Button>
						</div>
					</CardContent>
				</Card>
			</div>
		{/if}
	</div>
</div>
