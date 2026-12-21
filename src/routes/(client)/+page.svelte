<script lang="ts">
	import CartButton from '$lib/components/client/cart-button.svelte';
	import { availabilityBadge } from '$lib/utils/availability';
	import { onMount, onDestroy } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { Search, Cake, ArrowLeft, Instagram, Globe, ArrowRight, Maximize2, ChevronLeft, ChevronRight } from 'lucide-svelte';
		import { HOME_DEFAULTS, type HomeSettings } from '$lib/utils/home-settings';
	import { Menu, X } from 'lucide-svelte';

	$: ({ shop, categories, products, faqs, isShopActive, notFound } =
		$page.data);
	$: creations = ($page.data.creations || []) as Array<{ id: string; image_url: string; title: string | null; subtitle: string | null; description?: string | null; text_align?: string | null; creation_date?: string | null }>;

	// Fenêtre « réalisation » (au clic sur une photo)
	let crOpen: number | null = null;
	$: crCurrent = crOpen !== null ? creations[crOpen] : null;
	function crShow(i: number) {
		crOpen = i;
		if (typeof document !== 'undefined') document.body.style.overflow = 'hidden';
	}
	function crClose() {
		crOpen = null;
		if (typeof document !== 'undefined') document.body.style.overflow = '';
	}
	function crGo(d: number) {
		if (crOpen === null || !creations.length) return;
		crOpen = (crOpen + d + creations.length) % creations.length;
	}
	function crKey(e: KeyboardEvent) {
		if (crOpen === null) return;
		if (e.key === 'Escape') crClose();
		else if (e.key === 'ArrowRight') crGo(1);
		else if (e.key === 'ArrowLeft') crGo(-1);
	}
	const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
	function crDate(d?: string | null): string {
		const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
		return m ? `${Number(m[3])} ${MOIS_FR[Number(m[2]) - 1]} ${m[1]}` : '';
	}
	$: policyLinks = ($page.data.policyLinks || {}) as { cgv?: boolean; livraison?: boolean; mentions?: boolean; confidentialite?: boolean };
	$: igHandle = shop?.instagram ? '@' + String(shop.instagram).replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '') : '';
	$: igUrl = igHandle ? `https://instagram.com/${igHandle.slice(1)}` : '';
	const CONTACT_EMAIL = 'contact@jennynbevent.com';

	// Défilé « Nos réalisations »
	let crRow: HTMLDivElement;
	let crPage = 0;
	let crPages = 1;
	function crUpdate() {
		if (!crRow) return;
		crPages = Math.max(1, Math.ceil((crRow.scrollWidth - 4) / crRow.clientWidth));
		const atEnd = crRow.scrollLeft + crRow.clientWidth >= crRow.scrollWidth - 4;
		crPage = atEnd ? crPages - 1 : Math.min(crPages - 1, Math.round(crRow.scrollLeft / crRow.clientWidth));
	}
	function crScroll(dir: number) {
		crRow?.scrollBy({ left: dir * crRow.clientWidth, behavior: 'smooth' });
	}
	$: if (crRow && creations) setTimeout(crUpdate, 50);

	onMount(() => {
		if (!notFound && shop?.id) {
			import('$lib/utils/analytics').then(({ logPageView }) => {
				const { supabase } = $page.data;
				if (supabase) {
					logPageView(supabase, {
						page: '/',
						shop_id: shop.id,
					}).catch((err: unknown) => {
						console.error('Error tracking page_view:', err);
					});
				}
			});
		}
	});

	$: ({ customizations } = $page.data);
	$: customStyles = {
		// Fond rose pâle de la page d'accueil (sauf si une autre couleur que le blanc/gris par défaut est choisie)
		background: !customizations?.background_color || ['#fafafa', '#ffffff', '#fff'].includes(String(customizations.background_color).toLowerCase()) ? '#fbf5f7' : customizations.background_color,
		backgroundImage: customizations?.background_image_url
			? `url(${customizations.background_image_url})`
			: 'none',
		buttonStyle: `background-color: ${customizations?.button_color || '#BC90A5'}; color: ${customizations?.button_text_color || '#ffffff'};`,
		textStyle: `color: ${customizations?.text_color || '#333333'};`,
		iconStyle: `color: ${customizations?.icon_color || '#6b7280'};`,
		secondaryTextStyle: `color: ${customizations?.secondary_text_color || '#333333'};`,
		categoryBorderStyle: `border-color: ${customizations?.secondary_text_color || '#d1d5db'}; color: ${customizations?.secondary_text_color || '#333333'}; background-color: white;`,
		separatorColor: 'rgba(0, 0, 0, 0.3)',
	};

	type Product = { id: string; name: string; base_price: number; image_url: string | null; category_id: string | null; availability?: string; booking_type?: string; stock_low?: number | null };
	type Category = { id: string; name: string; description?: string | null };

	// « Tout voir » : ?categorie=<id> affiche toute la catégorie
	$: selectedCategory = $page.url.searchParams.get('categorie');
	let filteredProducts: Product[] = products;
	$: showBackButton = $page.url.searchParams.get('from') === 'app';

	function goBack() {
		if (typeof window !== 'undefined' && window.history.length > 1) {
			window.history.back();
		} else {
			goto('/');
		}
	}

	$: filteredProducts = currentSection ? currentSection.items : products;

	function formatPrice(price: number): string {
		return new Intl.NumberFormat('fr-FR', {
			style: 'currency',
			currency: 'EUR',
		}).format(price);
	}

	function viewProduct(productId: string) {
		const fromApp = $page.url.searchParams.get('from') === 'app';
		if (fromApp) {
			goto(`/product/${productId}?from=app`);
		} else {
			goto(`/product/${productId}`);
		}
	}

	// Lien « Contact » : page Contact si elle est activée, sinon Instagram
	$: contactHref = shop?.is_custom_accepted
		? '/contact'
		: shop?.instagram
			? `https://instagram.com/${shop.instagram.replace('@', '')}`
			: null;
	$: contactExternal = !!contactHref?.startsWith('http');

	// Bas de page
	$: locationSection = sections.find((sec) => /location/i.test(sec.name));
	$: footMenu = [
		{ label: 'Accueil', href: '/' },
		{ label: 'Boutique', href: '/#creations' },
		...(locationSection ? [{ label: 'Location', href: categoryHref(locationSection.id) }] : []),
		...(shop?.is_custom_accepted ? [{ label: 'Sur mesure', href: '/custom' }] : []),
		...(faqs && faqs.length > 0 ? [{ label: 'FAQ', href: '/faq' }] : []),
	];
	$: footInfo = [
		...(policyLinks.cgv ? [{ label: 'Conditions générales de vente', href: '/policies#cgv' }] : []),
		...(policyLinks.livraison ? [{ label: 'Livraison & retrait', href: '/policies#livraison' }] : []),
		...(policyLinks.mentions ? [{ label: 'Mentions légales', href: '/policies#mentions' }] : []),
		...(policyLinks.confidentialite ? [{ label: 'Politique de confidentialité', href: '/policies#confidentialite' }] : []),
	];

	// Un univers par catégorie contenant au moins un produit
	$: sections = [
		...((categories ?? []) as Category[])
			.map((c) => ({ ...c, items: (products as Product[]).filter((p) => p.category_id === c.id) }))
			.filter((c) => c.items.length > 0),
		...(() => {
			const ids = new Set(((categories ?? []) as Category[]).map((c) => c.id));
			const rest = (products as Product[]).filter((p) => !p.category_id || !ids.has(p.category_id));
			return rest.length ? [{ id: 'autres', name: 'Autres créations', description: '', items: rest }] : [];
		})(),
	];
	$: currentSection = selectedCategory ? sections.find((sec) => sec.id === selectedCategory) : null;
	// Réglages de la page d'accueil (textes + 3 images « Nos univers »)
	// Textes et images d'accueil fixés dans le code (HOME_DEFAULTS) ; images = 1re photo des 3 premières catégories
	const home: HomeSettings = HOME_DEFAULTS;
	$: PINK = customizations?.button_color || '#BC90A5';
	// Grande image d'accueil : photos à faire défiler (aquarelle rose)
	// Ordre : gâteau, panneau Mehendi (photo de l'article), miroir, plan de table QR code rose
	$: mehendiImage = ((products ?? []) as Product[]).find((p) => /mehendi/i.test(p.name) && p.image_url)?.image_url;
	$: heroSlides = [
		'/images/accueil/1-gateau.jpg',
		...(mehendiImage ? [mehendiImage] : []),
		'/images/accueil/2-miroir.jpg',
		'/images/accueil/5-plan-de-table.jpg'
	];
	let slider: HTMLDivElement;
	let slideIndex = 0;
	let autoTimer: ReturnType<typeof setInterval> | undefined;
	function onSlide() {
		if (slider) slideIndex = Math.round(slider.scrollLeft / slider.clientWidth);
	}
	function goSlide(i: number) {
		if (slider) slider.scrollTo({ left: i * slider.clientWidth, behavior: 'smooth' });
	}
	function stopAuto() {
		if (autoTimer) clearInterval(autoTimer);
		autoTimer = undefined;
	}
	onMount(() => {
		autoTimer = setInterval(() => goSlide((slideIndex + 1) % heroSlides.length), 5000);
	});
	onDestroy(stopAuto);
	$: washStyle = `background-color: ${PINK}26; background-image: radial-gradient(circle at 88% 12%, rgba(255,255,255,.9) 0, transparent 38%), radial-gradient(circle at 70% 90%, ${PINK}40 0, transparent 45%), radial-gradient(circle at 100% 60%, ${PINK}33 0, transparent 40%);`;
	// Collection « Nos univers » : la 1re photo de chaque catégorie
	$: collectionTiles = sections
		.filter((sec) => sec.id !== 'autres')
		.map((sec) => ({ href: categoryHref(sec.id), label: sec.name, image: sec.items.find((p) => p.image_url)?.image_url || '' }))
		.filter((t) => t.image);
	let menuOpen = false;

	function categoryHref(id: string) {
		const params = new URLSearchParams();
		params.set('categorie', id);
		if ($page.url.searchParams.get('from') === 'app') params.set('from', 'app');
		return `/?${params.toString()}#creations`;
	}
	function productHref(id: string) {
		return $page.url.searchParams.get('from') === 'app' ? `/product/${id}?from=app` : `/product/${id}`;
	}

	function goToFAQ() {
		goto('/faq');
	}

	$: productCount = products?.length || 0;
	$: hasCustomOrders = shop?.is_custom_accepted || false;
	$: seoTitle = shop?.name
		? `${shop.name}`
		: 'Boutique de créations personnalisées';
	$: seoDescription = shop?.bio
		? `${shop.bio} Commandez vos articles personnalisés en ligne. ${productCount > 0 ? `${productCount} créations disponibles. ` : ''}${hasCustomOrders ? 'Demandes sur mesure acceptées. ' : ''}Livraison et retrait disponibles.`
		: shop?.name
			? `Découvrez ${shop.name}, créations personnalisées pour vos événements. Commandez vos articles personnalisés en ligne${productCount > 0 ? ` parmi ${productCount} créations disponibles` : ''}. ${hasCustomOrders ? 'Demandes sur mesure acceptées. ' : ''}Livraison et retrait disponibles.`
			: 'Commandez vos articles personnalisés en ligne. Livraison et retrait disponibles.';
	$: seoKeywords = `${shop?.name || ''}, décoration événementielle, panneau de bienvenue, QR code mariage, articles personnalisés, commande en ligne, articles sur mesure${hasCustomOrders ? ', demande personnalisée' : ''}, livraison`;
	$: ogImageUrl = `${$page.url.origin}/og-jnb.png`;
</script>

<svelte:window on:keydown={crKey} />

<svelte:head>
	{#if notFound}
		<title>Boutique non trouvée</title>
		<meta
			name="description"
			content="Cette boutique n'existe pas ou n'est plus disponible"
		/>
	{:else}
		<title>{seoTitle}</title>
		<meta name="description" content={seoDescription} />
		<meta name="keywords" content={seoKeywords} />
		<meta property="og:title" content={seoTitle} />
		<meta property="og:description" content={seoDescription} />
		<meta property="og:type" content="website" />
		<meta property="og:url" content={$page.url.href} />
		<meta property="og:image" content={ogImageUrl} />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:title" content={seoTitle} />
		<meta name="twitter:description" content={seoDescription} />
		<meta name="twitter:image" content={ogImageUrl} />
		<link rel="preconnect" href="https://fonts.googleapis.com" />
		<link
			href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Playfair+Display:ital@0;1&display=swap"
			rel="stylesheet"
		/>
	{/if}
</svelte:head>

{#if notFound}
	<div
		class="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-white via-[#BB91A4]/10 to-white px-4 py-12"
	>
		<div class="mx-auto max-w-md text-center">
			<div class="mb-6 flex justify-center">
				<div
					class="rounded-full bg-gradient-to-br from-neutral-100 to-white p-4 shadow-sm"
				>
					<Search class="h-12 w-12 text-neutral-600" />
				</div>
			</div>
			<h1
				class="mb-4 text-2xl font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-3xl"
				style="font-weight: 600; letter-spacing: -0.03em;"
			>
				Boutique non trouvée
			</h1>
			<p
				class="mb-8 text-base leading-[180%] text-neutral-600 sm:text-lg"
				style="font-weight: 300; letter-spacing: -0.01em;"
			>
				Cette boutique n'existe pas ou n'est plus disponible.
			</p>
		</div>
	</div>
{:else}
	<div
		class="flex min-h-screen flex-col overflow-x-hidden"
		style="background-color: {customStyles.background}; background-image: {customStyles.backgroundImage}; background-size: cover; background-position: center; background-repeat: no-repeat; {customStyles.textStyle}"
	>
		<!-- BANDE DU HAUT -->
		{#if home.banner}
			<div class="overflow-hidden whitespace-nowrap px-2 py-2 text-center text-[clamp(7.5px,2.35vw,10px)] uppercase tracking-[0.05em] text-white sm:text-xs sm:tracking-[0.12em]" style="background-color: {PINK};">
				{home.banner}
			</div>
		{/if}

		<!-- EN-TÊTE : logo centré + menu des catégories -->
		<header class="relative border-b" style="border-color: rgba(0,0,0,0.08);">
			{#if showBackButton}
				<button on:click={goBack} class="absolute left-4 top-4 z-10 rounded-full bg-white/80 p-2 shadow-sm" style={customStyles.iconStyle} title="Retour">
					<ArrowLeft class="h-5 w-5" />
				</button>
			{:else}
				<button
					type="button"
					class="absolute left-3 top-[14px] z-10 rounded-full p-2 md:hidden"
					on:click={() => (menuOpen = !menuOpen)}
					aria-label="Menu"
				>
					{#if menuOpen}<X class="h-6 w-6" />{:else}<Menu class="h-6 w-6" />{/if}
				</button>
			{/if}
			<div class="absolute right-3 top-[14px] z-10 flex items-center md:right-10 md:top-7">
				{#if shop.instagram}
					<a href="https://instagram.com/{shop.instagram.replace('@', '')}" target="_blank" rel="noopener noreferrer" class="rounded-full p-2 hover:bg-black/5" style={customStyles.iconStyle} title="Instagram">
						<Instagram class="h-5 w-5" />
					</a>
				{/if}
				<CartButton style={customStyles.iconStyle} />
			</div>
			<a href={showBackButton ? '/?from=app' : '/'} class="flex flex-col items-center pb-4 pt-5 md:pb-0 md:pt-7">
				<span class="serif text-[24px] font-medium uppercase md:text-[38px]" style="letter-spacing: 0.22em;">{shop.name}</span>
			</a>
			<nav class="hidden flex-wrap justify-center gap-x-10 gap-y-2 px-6 pb-5 pt-4 text-[13px] uppercase tracking-[0.12em] md:flex">
				{#each sections as sec (sec.id)}
					<a href={categoryHref(sec.id)} class="hover:underline hover:underline-offset-4">{sec.name}</a>
				{/each}
			</nav>
			{#if menuOpen}
				<nav class="flex flex-col border-t px-6 py-3 text-[15px] md:hidden" style="border-color: rgba(0,0,0,0.08);">
					{#each sections as sec (sec.id)}
						<a href={categoryHref(sec.id)} on:click={() => (menuOpen = false)} class="py-2.5">{sec.name}</a>
					{/each}
				</nav>
			{/if}
		</header>

		{#if !isShopActive}
			<div class="flex flex-1 items-center justify-center px-4 py-16 text-center">
				<div class="max-w-md">
					<h2 class="serif mb-3 text-3xl font-semibold">Boutique temporairement fermée</h2>
					<p class="text-neutral-600">Cette boutique n'est pas disponible pour le moment. Revenez bientôt découvrir nos créations !</p>
				</div>
			</div>
		{:else if currentSection}
			<!-- PAGE D'UNE CATÉGORIE (« Tout voir ») -->
			<main id="creations" class="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-4 sm:px-6">
				<a href={showBackButton ? '/?from=app' : '/'} class="text-sm text-neutral-600 hover:underline">← Toutes les créations</a>
				<h1 class="playfair mt-3 text-4xl">{currentSection.name}</h1>
				{#if currentSection.description}<p class="mt-1 text-neutral-600">{currentSection.description}</p>{/if}
				<div class="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
					{#each currentSection.items as product (product.id)}
						<a href={productHref(product.id)} class="group block">
							<div class="relative aspect-square overflow-hidden rounded-xl bg-white shadow-sm">
{#if availabilityBadge(product.availability)}<span class="absolute left-2 top-2 z-10 rounded-full px-2.5 py-1 text-[11px] font-bold shadow {product.availability === 'out' ? 'bg-[#fde4e4] text-[#b42318]' : product.availability === 'soon' ? 'bg-white text-[#a3376a]' : 'bg-white text-neutral-600'}">{product.availability === 'out' ? 'Épuisé' : availabilityBadge(product.availability)}</span>{:else if product.stock_low}<span class="absolute left-2 top-2 z-10 rounded-full bg-[#fff1dc] px-2.5 py-1 text-[11px] font-bold text-[#a15c00] shadow">Plus que {product.stock_low}</span>{/if}
								{#if product.image_url}
									<img src={product.image_url} alt={product.name} loading="lazy" class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 {availabilityBadge(product.availability) ? 'opacity-50 grayscale' : ''}" />
								{:else}
									<div class="flex h-full items-center justify-center bg-[#BB91A4]/15"><Cake class="h-10 w-10 text-neutral-300" /></div>
								{/if}
							</div>
							<p class="mt-2 line-clamp-2 text-[15px] font-semibold leading-tight {availabilityBadge(product.availability) ? 'text-neutral-400' : ''}">{product.name}</p>
							<p class="mt-0.5 text-sm" style={`color: ${availabilityBadge(product.availability) ? '#b5b5b5' : customizations?.button_color || '#BC90A5'};`}>{formatPrice(product.base_price)}{product.booking_type === 'reservation' ? ' / jour' : ''}</p>
						</a>
					{/each}
				</div>
			</main>
		{:else}
			<!-- ACCUEIL -->
			<!-- Grande image aquarelle : photos à faire glisser + carte « Sublimez chaque instant » -->
			<section class="mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6 md:pt-10">
				<div class="aqua relative overflow-hidden rounded-[24px] md:rounded-[30px]" style={washStyle}>
					<div class="slides no-scrollbar" bind:this={slider} on:scroll={onSlide} on:touchstart={stopAuto} on:mousedown={stopAuto}>
						{#each heroSlides as src, i}
							<div class="slide"><img {src} alt="" loading={i === 0 ? 'eager' : 'lazy'} class="h-full w-full object-cover" /></div>
						{/each}
					</div>
					<div class="hero-card rounded-[24px] px-6 py-8 text-center md:px-10 md:py-11">
						<p class="text-[12px] tracking-[0.28em]" style="color: {PINK};">JNB EVENT</p>
						<h1 class="playfair mt-3 text-[32px] leading-[1.08] md:text-[46px]">Sublimez <i style="color: {PINK};">chaque instant</i></h1>
						<p class="mt-3 text-[14.5px] leading-relaxed text-neutral-600 md:mt-4 md:text-[15.5px]">Panneaux, plans de table, papeterie… et bien plus encore.</p>
						<a href="#creations" class="mt-6 inline-flex items-center gap-2 rounded-full px-8 py-3.5 text-[15px] text-white md:mt-7" style="background-color: {PINK};">Voir la boutique <ArrowRight class="h-4 w-4" /></a>
					</div>
					<div class="dots">
						{#each heroSlides as _, i}
							<button type="button" aria-label="Photo {i + 1}" on:click={() => { stopAuto(); goSlide(i); }} class="h-2 w-2 rounded-full border transition" style="border-color: {PINK}; background-color: {i === slideIndex ? PINK : 'rgba(255,255,255,.8)'};"></button>
						{/each}
					</div>
				</div>
			</section>

			<!-- COLLECTION · Nos univers : une photo par catégorie, à faire glisser -->
			{#if collectionTiles.length}
				<section class="mx-auto w-full pt-14 md:max-w-6xl md:px-6 md:pt-20">
					<h2 class="serif text-center text-[30px] font-medium uppercase md:text-[40px]" style="letter-spacing: 0.1em;">Boutique</h2>
					<p class="serif mt-1 text-center text-[26px] md:text-[32px]" style="color: {PINK};">Nos univers</p>
					<div class="no-scrollbar mt-8 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 md:mt-10 md:scroll-px-0 md:gap-4 md:px-0">
						{#each collectionTiles as tile}
							<a href={tile.href} class="group relative block aspect-[3/4] w-[72%] flex-none snap-start overflow-hidden md:w-[calc((100%-2rem)/3.15)]">
								<img src={tile.image} alt={tile.label} loading="lazy" class="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105" />
								<span class="pill serif absolute left-1/2 top-[55%] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-6 py-2.5 text-[20px] md:px-7 md:py-3 md:text-[26px]">{tile.label}</span>
							</a>
						{/each}
					</div>
				</section>
			{/if}

			<main id="creations" class="mx-auto mt-10 w-full max-w-6xl flex-1 scroll-mt-4 px-4 pb-10 sm:px-6">
				{#each sections as section (section.id)}
					<section class="border-t py-8" style="border-color: rgba(0,0,0,0.08);">
						<div class="flex items-end justify-between gap-4">
							<div class="min-w-0">
								<h2 class="playfair text-[30px] leading-tight md:text-[34px]">{section.name}</h2>
								{#if section.description}<p class="mt-0.5 text-sm text-neutral-600">{section.description}</p>{/if}
							</div>
							{#if section.items.length > 4}
								<a href={categoryHref(section.id)} class="flex-none text-sm font-medium hover:underline" style={`color: ${customizations?.button_color || '#BC90A5'};`}>Tout voir ({section.items.length}) →</a>
							{/if}
						</div>
						<!-- Téléphone : une ligne à faire glisser ; ordinateur : grille de 4 -->
						<div class="no-scrollbar -mx-4 mt-5 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:scroll-px-6 sm:px-6 md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
							{#each section.items.slice(0, 4) as product (product.id)}
								<a href={productHref(product.id)} class="group block w-[44%] flex-none snap-start md:w-auto">
									<div class="relative aspect-square overflow-hidden rounded-xl bg-white shadow-sm">
{#if availabilityBadge(product.availability)}<span class="absolute left-2 top-2 z-10 rounded-full px-2.5 py-1 text-[11px] font-bold shadow {product.availability === 'out' ? 'bg-[#fde4e4] text-[#b42318]' : product.availability === 'soon' ? 'bg-white text-[#a3376a]' : 'bg-white text-neutral-600'}">{product.availability === 'out' ? 'Épuisé' : availabilityBadge(product.availability)}</span>{:else if product.stock_low}<span class="absolute left-2 top-2 z-10 rounded-full bg-[#fff1dc] px-2.5 py-1 text-[11px] font-bold text-[#a15c00] shadow">Plus que {product.stock_low}</span>{/if}
										{#if product.image_url}
											<img src={product.image_url} alt={product.name} loading="lazy" class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 {availabilityBadge(product.availability) ? 'opacity-50 grayscale' : ''}" />
										{:else}
											<div class="flex h-full items-center justify-center bg-[#BB91A4]/15"><Cake class="h-10 w-10 text-neutral-300" /></div>
										{/if}
									</div>
									<p class="mt-2 line-clamp-2 text-[15px] font-semibold leading-tight {availabilityBadge(product.availability) ? 'text-neutral-400' : ''}">{product.name}</p>
									<p class="mt-0.5 text-sm" style={`color: ${availabilityBadge(product.availability) ? '#b5b5b5' : customizations?.button_color || '#BC90A5'};`}>{formatPrice(product.base_price)}{product.booking_type === 'reservation' ? ' / jour' : ''}</p>
								</a>
							{/each}
						</div>
					</section>
				{:else}
					<p class="py-16 text-center text-neutral-600">Aucune création disponible pour le moment.</p>
				{/each}

				{#if creations.length > 0}
					<section class="mt-6 border-t pb-8 pt-12" style="border-color: rgba(0,0,0,0.08);" aria-label="Nos réalisations">
						<div class="text-center">
							<h2 class="serif inline text-[34px] font-medium leading-tight md:text-[44px]">Nos réalisations</h2>
							{#if igHandle}
								<a href={igUrl} target="_blank" rel="noopener noreferrer" class="serif relative -top-1 block text-[21px] italic md:ml-3 md:inline md:text-[27px]" style="color: {PINK};">{igHandle}</a>
							{/if}
							<p class="mx-auto mt-2 max-w-2xl px-2 text-sm text-neutral-600 md:text-[15px]">{igHandle ? 'Quelques créations faites pour nos clients. Suivez-nous sur Instagram pour en voir plus.' : 'Quelques créations faites pour nos clients.'}</p>
						</div>
						<div class="relative mt-6">
							<div
								bind:this={crRow}
								on:scroll={crUpdate}
								class="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 md:mx-0 md:scroll-px-0 md:gap-4 md:px-0"
							>
								{#each creations as cr (cr.id)}
									<button
										type="button"
										on:click={() => crShow(creations.indexOf(cr))}
										class="cr-tile group relative block aspect-[4/5] w-[72%] max-w-[300px] flex-none cursor-pointer snap-start overflow-hidden rounded-2xl bg-white text-left shadow-sm md:w-[calc((100%-48px)/4)] md:max-w-none"
										aria-label={`Voir la réalisation ${cr.title || ''}`}
									>
										<img src={cr.image_url} alt={cr.title || 'Réalisation Jnb event'} loading="lazy" class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
										<span class="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-300 group-hover:bg-black/15"></span>
										<span class="pointer-events-none absolute left-1/2 top-[42%] hidden -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/95 px-4 py-2 text-[13.5px] font-bold opacity-0 shadow-lg transition-opacity duration-300 group-hover:opacity-100 md:flex" style="color: #7A4F60;">
											<Maximize2 class="h-3.5 w-3.5" /> Voir la réalisation
										</span>
										{#if cr.title || cr.subtitle}
											<div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-4 pb-3.5 pt-10 text-white">
												{#if cr.title}<p class="serif text-[20px] font-medium leading-tight md:text-[22px]">{cr.title}</p>{/if}
												{#if cr.subtitle}<p class="text-[13px] opacity-95">{cr.subtitle}</p>{/if}
											</div>
										{/if}
									</button>
								{/each}
							</div>
							{#if crPages > 1}
								<button type="button" on:click={() => crScroll(-1)} class="absolute -left-4 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-md md:flex {crPage === 0 ? 'invisible' : ''}" aria-label="Précédent">
									<ArrowLeft class="h-5 w-5" style="color: #7A4F60;" />
								</button>
								<button type="button" on:click={() => crScroll(1)} class="absolute -right-4 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-md md:flex {crPage >= crPages - 1 ? 'invisible' : ''}" aria-label="Suivant">
									<ArrowRight class="h-5 w-5" style="color: #7A4F60;" />
								</button>
							{/if}
						</div>
						{#if crPages > 1}
							<div class="mt-4 flex justify-center gap-1.5">
								{#each Array(crPages) as _, i}
									<span class="h-2 rounded-full transition-all {i === crPage ? 'w-5' : 'w-2'}" style="background-color: {i === crPage ? PINK : PINK + '55'};"></span>
								{/each}
							</div>
						{/if}
					</section>
				{/if}

				{#if crCurrent}
					<!-- Fenêtre « réalisation » -->
					<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
					<div class="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-0 md:p-6" on:click|self={crClose}>
						<div class="relative flex h-full w-full flex-col overflow-hidden bg-white md:h-[min(620px,90vh)] md:max-w-[1000px] md:flex-row md:rounded-2xl md:shadow-2xl" role="dialog" aria-modal="true" aria-label={crCurrent.title || 'Réalisation'}>
							<!-- En-tête (téléphone) : au-dessus de la photo -->
							<div class="flex flex-none items-center gap-3 border-b px-5 py-3 md:hidden" style="border-color: rgba(0,0,0,0.08); padding-top: max(0.75rem, env(safe-area-inset-top));">
								{#if igHandle}
									<a href={igUrl} target="_blank" rel="noopener noreferrer" class="flex items-center gap-3">
										<span class="flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-neutral-800"><Instagram class="h-[18px] w-[18px]" /></span>
										<span class="text-[16px] font-semibold text-neutral-900">{igHandle.slice(1)}</span>
									</a>
								{:else}
									<span class="serif text-[20px]">{shop.name}</span>
								{/if}
								<button type="button" on:click={crClose} class="ml-auto flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-100" aria-label="Fermer"><X class="h-5 w-5" /></button>
							</div>
							<!-- Photo -->
							<div class="relative flex h-[52vh] flex-none items-center justify-center bg-[#f3f0ec] md:h-auto md:flex-[1.2]">
								<img src={crCurrent.image_url} alt={crCurrent.title || 'Réalisation Jnb event'} class="max-h-full max-w-full object-contain" />
								{#if creations.length > 1}
									<button type="button" on:click={() => crGo(-1)} class="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow" aria-label="Précédente"><ChevronLeft class="h-5 w-5" style="color: #7A4F60;" /></button>
									<button type="button" on:click={() => crGo(1)} class="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow" aria-label="Suivante"><ChevronRight class="h-5 w-5" style="color: #7A4F60;" /></button>
								{/if}
							</div>
							<!-- Texte -->
							<div class="flex min-h-0 flex-1 flex-col">
								<div class="hidden items-center gap-3 border-b px-6 py-4 md:flex md:py-5" style="border-color: rgba(0,0,0,0.08);">
									{#if igHandle}
										<a href={igUrl} target="_blank" rel="noopener noreferrer" class="flex items-center gap-3">
											<span class="flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-neutral-800"><Instagram class="h-[18px] w-[18px]" /></span>
											<span class="text-[16px] font-semibold text-neutral-900">{igHandle.slice(1)}</span>
										</a>
									{:else}
										<span class="serif text-[20px]">{shop.name}</span>
									{/if}
									<button type="button" on:click={crClose} class="ml-auto flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-100" aria-label="Fermer"><X class="h-5 w-5" /></button>
								</div>
								<div class="min-h-0 flex-1 overflow-y-auto px-6 py-6">
									{#if crCurrent.title}<h3 class="serif text-[28px] font-medium leading-tight text-neutral-900 md:text-[32px]">{crCurrent.title}</h3>{/if}
									{#if crCurrent.subtitle}<p class="mt-1 text-[15px] font-semibold" style="color: #7A4F60;">{crCurrent.subtitle}</p>{/if}
									{#if crCurrent.description}
										<p class="mt-4 whitespace-pre-wrap break-words text-[15.5px] leading-[1.7] text-neutral-700" style="text-align: {['left', 'center', 'right'].includes(String(crCurrent.text_align)) ? crCurrent.text_align : 'left'};">{crCurrent.description}</p>
									{/if}
								</div>
								<div class="flex items-center justify-between border-t px-6 py-4 text-[14px] text-neutral-600" style="border-color: rgba(0,0,0,0.08);">
									<span>{crDate(crCurrent.creation_date)}</span>
									{#if creations.length > 1}
										<span class="flex items-center gap-3 font-semibold text-neutral-700">
											<button type="button" on:click={() => crGo(-1)} class="flex h-8 w-8 items-center justify-center rounded-full border" aria-label="Précédente"><ChevronLeft class="h-4 w-4" style="color: #7A4F60;" /></button>
											{(crOpen ?? 0) + 1} / {creations.length}
											<button type="button" on:click={() => crGo(1)} class="flex h-8 w-8 items-center justify-center rounded-full border" aria-label="Suivante"><ChevronRight class="h-4 w-4" style="color: #7A4F60;" /></button>
										</span>
									{/if}
								</div>
							</div>
						</div>
					</div>
				{/if}

				{#if contactHref}
					<section class="mt-4 rounded-2xl px-6 py-12 text-center" style={washStyle}>
						<h2 class="serif text-[32px] font-medium md:text-[38px]">Une idée sur mesure ?</h2>
						<p class="mx-auto mt-2 max-w-md text-neutral-600">Panneau photo, création personnalisée… Racontez-nous votre événement, on vous répond rapidement.</p>
						<a href={contactHref} target={contactExternal ? '_blank' : undefined} rel={contactExternal ? 'noopener noreferrer' : undefined} class="mt-6 inline-flex items-center gap-2 rounded-full px-8 py-3.5 text-[15px] text-white" style="background-color: {PINK};">
							Nous contacter <ArrowRight class="h-4 w-4" />
						</a>
					</section>
				{/if}
			</main>
		{/if}

		<footer class="mt-auto text-white" style="background-color: {PINK};">
			<div class="mx-auto max-w-6xl px-6 pb-6 pt-10 md:px-10 md:pt-14">
				<div class="md:grid md:grid-cols-[1.7fr_0.8fr_1.1fr_0.9fr] md:gap-10">
					<!-- Marque -->
					<div class="text-center md:text-left">
						<p class="serif text-[26px] uppercase md:text-[32px]" style="letter-spacing: 0.24em;">{shop.name}</p>
						<p class="serif mt-1 whitespace-nowrap text-[16px] italic opacity-90 md:text-[19px]">Créations personnalisées pour vos événements</p>
						<div class="mt-4 flex justify-center gap-2.5 md:justify-start">
							{#if shop.instagram}
								<a href={igUrl || `https://instagram.com/${shop.instagram.replace('@', '')}`} target="_blank" rel="noopener noreferrer" class="flex h-10 w-10 items-center justify-center rounded-full border border-white/60 hover:bg-white/15" title="Instagram"><Instagram class="h-[18px] w-[18px]" /></a>
							{/if}
							{#if shop.tiktok}
								<a href="https://www.tiktok.com/@{shop.tiktok.replace('@', '')}" target="_blank" rel="noopener noreferrer" class="flex h-10 w-10 items-center justify-center rounded-full border border-white/60 hover:bg-white/15" title="TikTok">
									<svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" /><path d="M14 3c.4 2.6 2.2 4.4 5 4.6" /></svg>
								</a>
							{/if}
							{#if shop.website}
								<a href={shop.website.startsWith('http') ? shop.website : `https://${shop.website}`} target="_blank" rel="noopener noreferrer" class="flex h-10 w-10 items-center justify-center rounded-full border border-white/60 hover:bg-white/15" title="Site"><Globe class="h-[18px] w-[18px]" /></a>
							{/if}
						</div>
					</div>

					<!-- Ordinateur : colonnes -->
					<div class="hidden md:block">
						<p class="foot-h">Menu</p>
						<ul class="foot-ul">
							{#each footMenu as l}<li><a href={l.href} class="hover:underline">{l.label}</a></li>{/each}
						</ul>
					</div>
					<div class="hidden md:block">
						{#if footInfo.length}
							<p class="foot-h">Informations</p>
							<ul class="foot-ul">
								{#each footInfo as l}<li><a href={l.href} class="hover:underline">{l.label}</a></li>{/each}
							</ul>
						{/if}
					</div>
					<div class="hidden md:block">
						<p class="foot-h">Contact</p>
						<ul class="foot-ul">
							<li><a href="mailto:{CONTACT_EMAIL}" class="hover:underline">{CONTACT_EMAIL}</a></li>
							{#if contactHref}<li><a href={contactHref} target={contactExternal ? '_blank' : undefined} rel={contactExternal ? 'noopener noreferrer' : undefined} class="hover:underline">Nous contacter</a></li>{/if}
						</ul>
					</div>
				</div>

				<!-- Téléphone : lignes repliables -->
				<div class="mt-6 border-t border-white/35 text-left md:hidden">
					<details class="foot-acc">
						<summary>Menu<span></span></summary>
						<ul>{#each footMenu as l}<li><a href={l.href}>{l.label}</a></li>{/each}</ul>
					</details>
					{#if footInfo.length}
						<details class="foot-acc">
							<summary>Informations<span></span></summary>
							<ul>{#each footInfo as l}<li><a href={l.href}>{l.label}</a></li>{/each}</ul>
						</details>
					{/if}
					<details class="foot-acc">
						<summary>Contact<span></span></summary>
						<ul>
							<li><a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a></li>
							{#if contactHref}<li><a href={contactHref} target={contactExternal ? '_blank' : undefined} rel={contactExternal ? 'noopener noreferrer' : undefined}>Nous contacter</a></li>{/if}
						</ul>
					</details>
				</div>

				<div class="mt-6 flex flex-col items-center justify-between gap-1 border-white/35 text-center text-[12px] opacity-85 md:mt-10 md:flex-row md:border-t md:pt-5 md:text-[13px]">
					<span>© {new Date().getFullYear()} {shop.name} · Tous droits réservés</span>
					<span class="hidden md:inline">Paiement sécurisé · Carte bancaire · PayPal</span>
				</div>
			</div>
		</footer>
	</div>
{/if}

<style>
	.foot-h {
		margin-bottom: 14px;
		font-size: 13.5px;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}
	.foot-ul li {
		margin-bottom: 9px;
		font-size: 15px;
		opacity: 0.95;
	}
	.foot-acc {
		border-bottom: 1px solid rgba(255, 255, 255, 0.35);
	}
	.foot-acc summary {
		display: flex;
		cursor: pointer;
		list-style: none;
		justify-content: space-between;
		align-items: center;
		padding: 14px 4px;
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}
	.foot-acc summary::-webkit-details-marker {
		display: none;
	}
	.foot-acc summary span::after {
		content: '+';
		font-size: 20px;
		font-weight: 400;
	}
	.foot-acc[open] summary span::after {
		content: '–';
	}
	.foot-acc ul {
		padding: 0 4px 12px;
	}
	.foot-acc li {
		padding: 5px 0;
		font-size: 14.5px;
	}
	.serif {
		font-family: 'Cormorant Garamond', Georgia, serif;
		letter-spacing: -0.01em;
	}
	.playfair {
		font-family: 'Playfair Display', Georgia, serif;
		font-weight: 400;
	}
	.aqua {
		padding-bottom: 18px;
	}
	.slides {
		display: flex;
		height: 330px;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		-webkit-mask-image: linear-gradient(180deg, #000 72%, transparent 100%);
		mask-image: linear-gradient(180deg, #000 72%, transparent 100%);
	}
	.slide {
		flex: 0 0 100%;
		scroll-snap-align: start;
	}
	.hero-card {
		position: relative;
		margin: -96px 14px 0;
		background: rgba(255, 255, 255, 0.78);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		box-shadow: 0 18px 45px rgba(120, 70, 90, 0.1);
	}
	.dots {
		display: flex;
		justify-content: center;
		gap: 8px;
		margin-top: 16px;
	}
	@media (min-width: 768px) {
		.aqua {
			height: 600px;
			padding-bottom: 0;
		}
		.slides {
			position: absolute;
			left: 0;
			top: 0;
			bottom: 0;
			width: 64%;
			height: auto;
			-webkit-mask-image: linear-gradient(90deg, #000 62%, transparent 98%);
			mask-image: linear-gradient(90deg, #000 62%, transparent 98%);
		}
		.hero-card {
			position: absolute;
			right: 56px;
			top: 50%;
			transform: translateY(-50%);
			margin: 0;
			width: 440px;
		}
		.dots {
			position: absolute;
			left: 0;
			width: 64%;
			bottom: 22px;
			margin: 0;
		}
	}
	.pill {
		background: rgba(240, 236, 236, 0.85);
		backdrop-filter: blur(6px);
		-webkit-backdrop-filter: blur(6px);
		color: #2e2427;
	}
	.no-scrollbar {
		scrollbar-width: none;
		-webkit-overflow-scrolling: touch;
	}
	.no-scrollbar::-webkit-scrollbar {
		display: none;
	}
</style>
