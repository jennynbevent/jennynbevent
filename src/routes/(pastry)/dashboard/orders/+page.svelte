<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle,
	} from '$lib/components/ui/card';
	import { Badge } from '$lib/components/ui/badge';
	import {
		Calendar,
		User,
		Mail,
		Clock,
		Check,
		AlertCircle,
		XCircle,
		Package,
		CheckSquare,
	} from 'lucide-svelte';
	import { groupByCart, cartSummary } from '$lib/cart/group';

	// Types
	interface Order {
		id: string;
		customer_name: string;
		customer_email: string;
		pickup_date: string;
		pickup_time: string | null;
		pickup_date_end?: string | null;
		status: string;
		total_amount: number | null;
		product_name: string | null;
		additional_information: string | null;
		chef_message: string | null;
		created_at: string;
		products?: { name: string; image_url: string | null } | null;
		chef_pickup_date: string | null;
		chef_pickup_time: string | null;
		is_pending?: boolean; // Flag pour identifier les pending_orders
		order_ref?: string | null; // Référence de commande
		cart_ref?: string | null; // Panier : commandes passées ensemble
		cart_size?: number;
		is_relais?: boolean;
	}

	// Données de la page
	$: ({ orders, pendingOrders, statusCounts, orderLimitStats } = $page.data);

	// État du filtre
	let selectedStatus: string | null = null;
	let filteredOrders: Order[] = orders || [];

	// Filtrer les commandes quand le statut change
	$: filteredOrders =
		selectedStatus === null || selectedStatus === 'all'
			? orders || [] // "Tout" : uniquement les commandes normales
			: selectedStatus === 'non_finalisee'
				? pendingOrders || [] // "Non finalisée" : uniquement les pending_orders
				: (orders || []).filter(
						(order: Order) => order.status === selectedStatus,
					);

	// Un panier = une seule carte (chaque article garde son statut)
	$: listToShow = groupByCart(filteredOrders as any[]).map((g) =>
		g.isCart ? { ...g.first, __items: g.items, __sum: cartSummary(g.items) } : g.first,
	);
	$: cartGroupsAll = groupByCart((orders || []) as any[]);
	$: counts = (() => {
		const c: Record<string, number> = { all: cartGroupsAll.length };
		for (const st of ['to_verify', 'confirmed', 'ready', 'completed']) c[st] = cartGroupsAll.filter((g) => g.items.some((i: any) => i.status === st)).length;
		return c;
	})();
	// Commande terminée (ou refusée) : bandeau vert + carte grisée (toujours cliquable)
	// Livraison : date d'envoi réelle si le colis est parti
	const shippedOn = (o: any) => ((o.status === 'ready' || o.status === 'completed') && o.shipped_at ? o.shipped_at : null);
	// À traiter : paiement à vérifier ou commande en cours
	const isTodo = (st: string | null | undefined) => st === 'to_verify' || st === 'confirmed';
	const isDone = (st: string | null | undefined) => st === 'completed' || st === 'refused';
	const DONECLS = "relative pt-7 opacity-60 hover:opacity-100 before:absolute before:inset-x-0 before:top-0 before:rounded-t-lg before:bg-[#dff0df] before:py-1 before:text-center before:text-xs before:font-semibold before:text-[#2f6b2f] before:content-['✅_Commande_terminée']";

	function cartStatusText(o: any): string {
		const sum = o.__sum;
		const relais = o.__items.some((i: any) => i.is_relais);
		if (relais && sum.shipped > 0 && sum.shipped < sum.count && (sum.status === 'confirmed' || sum.status === 'ready')) return `Expédiée ${sum.shipped}/${sum.count}`;
		return relais && sum.status === 'ready' ? 'Expédiée' : getStatusText(sum.status);
	}

	// Fonction pour formater le prix
	function formatPrice(price: number | null): string {
		if (!price) return 'Non défini';
		return new Intl.NumberFormat('fr-FR', {
			style: 'currency',
			currency: 'EUR',
		}).format(price);
	}

	// Fonction pour formater la date
	function formatDate(dateString: string): string {
		const date = new Date(dateString);
		return new Intl.DateTimeFormat('fr-FR', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
		}).format(date);
	}

	// Fonction pour normaliser une date (extraire uniquement année, mois, jour)
	// Cela évite les problèmes de fuseau horaire en créant une date locale à minuit
	function normalizeDate(dateString: string | Date): Date {
		const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
		// Extraire les composants de date en utilisant les méthodes locales (pas UTC)
		// pour éviter les problèmes de fuseau horaire
		const year = date.getFullYear();
		const month = date.getMonth();
		const day = date.getDate();
		// Créer une nouvelle date locale à minuit (pas UTC)
		return new Date(year, month, day, 0, 0, 0, 0);
	}

	// Fonction pour obtenir l'icône du statut
	function getStatusIcon(status: string) {
		switch (status) {
			case 'non_finalisee':
				return AlertCircle;
			case 'to_verify':
				return AlertCircle;
			case 'pending':
				return Clock;
			case 'quoted':
				return AlertCircle;
			case 'confirmed':
				return Check;
			case 'ready':
				return Package;
			case 'completed':
				return CheckSquare;
			case 'refused':
				return XCircle;
			default:
				return Clock;
		}
	}

	// Fonction pour obtenir la couleur du statut
	function getStatusColor(status: string): string {
		switch (status) {
			case 'non_finalisee':
				return 'bg-red-100 text-red-800 border-red-200';
			case 'to_verify':
				return 'bg-orange-100 text-orange-800 border-orange-200';
			case 'pending':
				return 'bg-yellow-100 text-yellow-800 border-yellow-200';
			case 'quoted':
				return 'bg-blue-100 text-blue-800 border-blue-200';
			case 'confirmed':
				return 'bg-green-100 text-green-800 border-green-200';
			case 'ready':
				return 'bg-purple-100 text-purple-800 border-purple-200';
			case 'completed':
				return 'bg-gray-100 text-gray-800 border-gray-200';
			case 'refused':
				return 'bg-red-100 text-red-800 border-red-200';
			default:
				return 'bg-gray-100 text-gray-800 border-gray-200';
		}
	}

	// Fonction pour obtenir le texte du statut
	function getStatusText(status: string): string {
		switch (status) {
			case 'non_finalisee':
				return 'Non finalisée';
			case 'to_verify':
				return 'Paiement à confirmer';
			case 'pending':
				return 'Devis à faire';
			case 'quoted':
				return 'Devis envoyé';
			case 'confirmed':
				return 'En cours';
			case 'ready':
				return 'Prête';
			case 'completed':
				return 'Terminée';
			case 'refused':
				return 'Refusée';
			default:
				return status;
		}
	}

	// Fonction pour rediriger vers le détail d'une commande
	function viewOrder(orderId: string) {
		goto(`/dashboard/orders/${orderId}`);
	}

	// Fonction pour obtenir le nom du produit ou "Commande personnalisée"
	function getProductName(order: Order): string {
		if (order.product_name) {
			return order.product_name;
		}
		if (order.products?.name) {
			return order.products.name;
		}
		return 'Commande personnalisée';
	}

	// Fonction pour grouper les commandes filtrées par date de livraison
	function groupOrdersByDate(orders: Order[]) {
		const groups: Record<string, Order[]> = {};
		// Normaliser la date d'aujourd'hui pour éviter les problèmes de fuseau horaire
		const today = normalizeDate(new Date());

		orders.forEach((order) => {
			// Normaliser la date de récupération pour éviter les problèmes de fuseau horaire
			const pickupDate = normalizeDate(order.pickup_date);

			const dateKey = getDateKey(pickupDate, today);

			if (!groups[dateKey]) {
				groups[dateKey] = [];
			}
			groups[dateKey].push(order);
		});

		// Trier les commandes dans chaque groupe par heure de récupération
		Object.keys(groups).forEach((key) => {
			groups[key].sort((a, b) => {
				// Si aucune heure n'est définie, mettre à la fin
				if (!a.pickup_time && !b.pickup_time) return 0;
				if (!a.pickup_time) return 1;
				if (!b.pickup_time) return -1;

				// Comparer les heures (format HH:MM)
				return a.pickup_time.localeCompare(b.pickup_time);
			});
		});

		// Trier les groupes par ordre chronologique
		const sortedGroups: Record<string, Order[]> = {};
		const dateOrder = [
			"Aujourd'hui",
			'Demain',
			'Dans 2 jours',
			'Dans 3 jours',
			'Dans 4 jours',
			'Dans 5 jours',
			'Dans 6 jours',
			'Dans 1 semaine',
		];

		// Ajouter d'abord les groupes fixes dans l'ordre
		dateOrder.forEach((key) => {
			if (groups[key]) {
				sortedGroups[key] = groups[key];
			}
		});

		// Ajouter les autres groupes (dates au-delà d'une semaine) dans l'ordre
		Object.keys(groups)
			.filter((key) => !dateOrder.includes(key))
			.sort((a, b) => {
				// Trier les dates par ordre chronologique
				const aMatch = a.match(/Dans (\d+) semaine/);
				const bMatch = b.match(/Dans (\d+) semaine/);

				if (aMatch && bMatch) {
					return parseInt(aMatch[1]) - parseInt(bMatch[1]);
				}

				return 0;
			})
			.forEach((key) => {
				sortedGroups[key] = groups[key];
			});

		return sortedGroups;
	}

	// Fonction pour obtenir la clé de date
	function getDateKey(pickupDate: Date, today: Date): string {
		const diffTime = pickupDate.getTime() - today.getTime();
		const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

		if (diffDays === 0) {
			return "Aujourd'hui";
		} else if (diffDays === 1) {
			return 'Demain';
		} else if (diffDays === 2) {
			return 'Dans 2 jours';
		} else if (diffDays === 3) {
			return 'Dans 3 jours';
		} else if (diffDays === 4) {
			return 'Dans 4 jours';
		} else if (diffDays === 5) {
			return 'Dans 5 jours';
		} else if (diffDays === 6) {
			return 'Dans 6 jours';
		} else if (diffDays === 7) {
			return 'Dans 1 semaine';
		} else {
			// Au-delà d'une semaine, afficher la date complète
			return pickupDate.toLocaleDateString('fr-FR', {
				day: 'numeric',
				month: 'long',
				year: 'numeric',
			});
		}
	}
</script>

<svelte:head>
	<title>Mes Commandes - Jennynbevent</title>
</svelte:head>

<div class="container mx-auto space-y-6 p-3 md:p-6">
	<!-- En-tête -->
	<div
		class="flex flex-col space-y-4 sm:flex-row sm:items-center sm:justify-between sm:space-y-0"
	>
		<div>
			<h1 class="text-3xl font-bold">Mes Commandes</h1>
			<p class="text-muted-foreground">Gérez toutes vos commandes</p>
			{#if orderLimitStats}
				{#if orderLimitStats.plan === 'free'}
					<!-- Plan gratuit : afficher le message de souscription -->
					<p class="mt-1 text-xs text-[#BC90A5]">
						{orderLimitStats.orderCount}/{orderLimitStats.orderLimit} ce mois, 
						<a
							href="/subscription"
							class="underline transition-colors hover:text-[#BE85A5]"
						>
							souscrivez à un plan
						</a>
						{' '}pour augmenter la limite
					</p>
				{:else if orderLimitStats.orderLimit < 999999}
					<!-- Plan avec limite (Starter) : afficher juste X/Y -->
					<p class="mt-1 text-xs text-[#BC90A5]">
						{orderLimitStats.orderCount}/{orderLimitStats.orderLimit} ce mois
					</p>
				{/if}
			{/if}
		</div>
	</div>

	<!-- Section de filtres -->
	<div class="space-y-4">
		<div class="overflow-x-auto">
			<div class="flex min-w-max gap-2 pb-4 pr-3 pt-3">
				<!-- Filtre "Tout" -->
				<Button
					variant={selectedStatus === null ? 'default' : 'outline'}
					size="sm"
					on:click={() => (selectedStatus = null)}
					class="whitespace-nowrap"
				>
					Tout ({counts.all})
				</Button>

				<Button
					variant={selectedStatus === 'to_verify' ? 'default' : 'outline'}
					size="sm"
					on:click={() => (selectedStatus = 'to_verify')}
					class="relative overflow-visible whitespace-nowrap"
				>
					Paiement à confirmer ({counts.to_verify || 0})
					{#if counts.to_verify}<span class="absolute -right-2 -top-2 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold leading-none text-white shadow ring-2 ring-[#f5f1ee]">{counts.to_verify}</span>{/if}
				</Button>

				<Button
					variant={selectedStatus === 'confirmed' ? 'default' : 'outline'}
					size="sm"
					on:click={() => (selectedStatus = 'confirmed')}
					class="relative overflow-visible whitespace-nowrap"
				>
					En cours ({counts.confirmed})
					{#if counts.confirmed}<span class="absolute -right-2 -top-2 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-orange-500 px-1 text-[11px] font-bold leading-none text-white shadow ring-2 ring-[#f5f1ee]">{counts.confirmed}</span>{/if}
				</Button>

				<Button
					variant={selectedStatus === 'ready' ? 'default' : 'outline'}
					size="sm"
					on:click={() => (selectedStatus = 'ready')}
					class="whitespace-nowrap"
				>
					Prêtes / Expédiées ({counts.ready})
				</Button>

				<Button
					variant={selectedStatus === 'completed' ? 'default' : 'outline'}
					size="sm"
					on:click={() => (selectedStatus = 'completed')}
					class="whitespace-nowrap"
				>
					Terminées ({counts.completed})
				</Button>

				<!-- Bouton "Non finalisée" à la fin avec style discret -->
				<Button
					variant={selectedStatus === 'non_finalisee' ? 'secondary' : 'ghost'}
					size="sm"
					on:click={() => (selectedStatus = 'non_finalisee')}
					class="whitespace-nowrap text-muted-foreground hover:text-foreground"
				>
					Non finalisée ({statusCounts.non_finalisee || 0})
				</Button>
			</div>
		</div>

		</div>

	<!-- Liste des commandes groupées par date -->
	<div class="space-y-8">
		{#if filteredOrders && filteredOrders.length > 0}
			{#each Object.entries(groupOrdersByDate(listToShow)) as [dateGroup, ordersInGroup]}
				<div class="space-y-4">
					<!-- En-tête du groupe de date -->
					<div class="flex items-center gap-2">
						<h2 class="text-lg font-semibold">{dateGroup}</h2>
						<Badge variant="outline"
							>{ordersInGroup.length} commande{ordersInGroup.length > 1
								? 's'
								: ''}</Badge
						>
					</div>

					<!-- Commandes du groupe -->
					<div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
						{#each ordersInGroup as order}
							{#if order.__items}
								<div class="relative">{#if isTodo(order.__sum.status)}<span class="absolute -right-1.5 -top-1.5 z-10 h-4 w-4 rounded-full ring-2 ring-[#f5f1ee] {order.__sum.status === 'to_verify' ? 'bg-red-500' : 'bg-orange-500'}" title="À traiter"></span>{/if}
<Card class="border-l-4 border-l-[#BC90A5] transition hover:shadow-md {isDone(order.__sum.status) ? DONECLS : ''}">
									<div class="cursor-pointer" on:click={() => viewOrder(order.id)} on:keydown={(e) => e.key === 'Enter' && viewOrder(order.id)} role="button" tabindex="0">
										<CardHeader class="pb-3">
											<div class="flex items-start justify-between gap-2">
												<div class="min-w-0 flex-1">
													<span class="rounded-md bg-[#F3E6EA] px-2 py-0.5 text-sm font-semibold text-[#7A4F60]">🛍️ Panier · {order.__sum.count} articles</span>
													<CardDescription class="mt-2">
														<span class="flex items-center gap-2 text-sm"><User class="h-3 w-3" />{order.customer_name}</span>
													</CardDescription>
												</div>
												<div class="flex flex-col items-end gap-2">
													<div class={`${getStatusColor(order.__sum.shipped > 0 && order.__sum.status === 'confirmed' ? 'ready' : order.__sum.status)} inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium`}>
														<svelte:component this={getStatusIcon(order.__sum.status)} class="mr-1 h-3 w-3" />
														<span>{cartStatusText(order)}</span>
													</div>
													{#if order.__items.some((i) => i.is_relais)}<span class="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">📦 Livraison</span>{/if}
													<span class="text-sm font-semibold text-green-600">{formatPrice(order.__sum.total)}</span>
												</div>
											</div>
										</CardHeader>
										<CardContent class="space-y-1.5">
											{#each order.__items as it (it.id)}
												<a href="/dashboard/orders/{it.id}" on:click|stopPropagation class="flex items-center justify-between gap-2 rounded-lg bg-[#FCF9FA] px-2.5 py-1.5 text-sm hover:bg-[#FBF6F8]">
													<span class="min-w-0 truncate">{getProductName(it)}</span>
													<span class={`${getStatusColor(it.status)} shrink-0 rounded-full px-2 py-0.5 text-[11px]`}>{it.is_relais && it.status === 'ready' ? 'Expédiée' : it.is_relais && it.status === 'confirmed' ? 'À expédier' : getStatusText(it.status)}</span>
												</a>
											{/each}
											<div class="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
												<Clock class="h-3 w-3" /><span>Créée le {formatDate(order.created_at)}</span>
											</div>
										</CardContent>
									</div>
								</Card>
								</div>
							{:else}
							<div class="relative">{#if isTodo(order.status)}<span class="absolute -right-1.5 -top-1.5 z-10 h-4 w-4 rounded-full ring-2 ring-[#f5f1ee] {order.status === 'to_verify' ? 'bg-red-500' : 'bg-orange-500'}" title="À traiter"></span>{/if}
<Card class="transition hover:shadow-md {order.cart_ref && (order.cart_size || 1) > 1 ? 'border-l-4 border-l-[#BC90A5]' : ''} {isDone(order.status) ? DONECLS : ''}">
								<div
									class="cursor-pointer"
									on:click={() => viewOrder(order.id)}
									on:keydown={(e) => e.key === 'Enter' && viewOrder(order.id)}
									role="button"
									tabindex="0"
								>
									{#if order.cart_ref && (order.cart_size || 1) > 1}
										<div class="rounded-t-lg bg-[#FBF6F8] px-3 py-1.5 text-xs font-semibold text-[#7A4F60]">
											🛍️ Panier #{order.cart_ref} · {order.cart_size} articles · {order.customer_name}
										</div>
									{/if}
									{#if order.is_pending}
										<!-- Bandeau d'alerte pour les commandes non finalisées -->
										<div class="mb-2 rounded-t-lg bg-red-50 p-2 text-xs text-red-700">
											⚠️ Commande non finalisée - Le client a peut-être payé mais n'a pas validé sa commande
										</div>
									{/if}
									<CardHeader>
										<div class="flex items-start justify-between">
											<div class="flex-1">
												<CardTitle class="text-lg"
													>{getProductName(order)}</CardTitle
												>
												<CardDescription class="mt-1">
													<div class="flex items-center gap-2 text-sm">
														<User class="h-3 w-3" />
														{order.customer_name}
													</div>
												</CardDescription>
											</div>

											<div class="flex flex-col items-end gap-2">
												<div
													class={`${getStatusColor(order.status)} inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium`}
												>
													<svelte:component
														this={getStatusIcon(order.status)}
														class="mr-1 h-3 w-3"
													/>
													<span class="text-current"
														>{order.is_relais && order.status === 'ready' ? 'Expédiée' : getStatusText(order.status)}</span
													>
												</div>
												{#if order.is_relais}
													<span class="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">📦 Livraison</span>
												{/if}
												{#if order.total_amount}
													<span class="text-sm font-medium text-green-600">
														{formatPrice(order.total_amount)}
													</span>
												{/if}
											</div>
										</div>
									</CardHeader>

									<CardContent>
										<div class="space-y-2">
											<!-- Date de récupération ou plage -->
											<div
												class="flex items-center gap-2 text-sm text-muted-foreground"
											>
												<Calendar class="h-3 w-3" />
												<span>
													{order.pickup_date_end ? 'Location : ' : order.is_relais ? (shippedOn(order) ? 'Envoyée le ' : 'Envoi prévu : ') : 'Retrait : '}
													<span class="font-medium text-foreground">
														{#if order.is_relais && !order.pickup_date_end}
															{formatDate(shippedOn(order) || order.pickup_date)}
														{:else if order.pickup_date_end}
															Du {formatDate(order.pickup_date)}{order.pickup_time ? ' à ' + order.pickup_time.substring(0, 5) : ''} au {formatDate(order.pickup_date_end)}{order.customization_data?.['Heure de restitution']?.value ? ' à ' + order.customization_data['Heure de restitution'].value : ''}
														{:else}
															{formatDate(order.pickup_date)}
															{#if order.pickup_time}
																<span class="ml-1 text-gray-900">{order.pickup_time.substring(0, 5)}</span>
															{/if}
														{/if}
													</span>
												</span>
											</div>

											<!-- Email du client -->
											<div
												class="flex items-center gap-2 text-sm text-muted-foreground"
											>
												<Mail class="h-3 w-3" />
												<span>{order.customer_email}</span>
											</div>

											<!-- Date de création -->
											<div
												class="flex items-center gap-2 text-sm text-muted-foreground"
											>
												<Clock class="h-3 w-3" />
												<span>Créée le {formatDate(order.created_at)}</span>
											</div>
										</div>
									</CardContent>
								</div>
							</Card>
							</div>
							{/if}
						{/each}
					</div>
				</div>
			{/each}
		{:else}
			<!-- Aucune commande -->
			<div class="py-12 text-center">
				<Package class="mx-auto h-12 w-12 text-muted-foreground" />
				<h3 class="mt-4 text-lg font-semibold">Aucune commande</h3>
				<p class="mt-2 text-muted-foreground">
					{#if selectedStatus}
						Aucune commande avec le statut "{getStatusText(selectedStatus)}"
					{:else}
						Vous n'avez pas encore reçu de commandes
					{/if}
				</p>
			</div>
		{/if}
	</div>
</div>
