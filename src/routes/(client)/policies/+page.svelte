<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { ArrowLeft, FileText } from 'lucide-svelte';
	import { ClientFooter } from '$lib/components';
	import SocialMediaIcons from '$lib/components/client/social-media-icons.svelte';

	$: ({ shop, policies, customizations } = $page.data);

	$: customStyles = {
		background: customizations?.background_color || '#fafafa',
		backgroundImage: customizations?.background_image_url
			? `url(${customizations.background_image_url})`
			: 'none',
		buttonStyle: `background-color: ${customizations?.button_color || '#BC90A5'}; color: ${customizations?.button_text_color || '#ffffff'};`,
		textStyle: `color: ${customizations?.text_color || '#333333'};`,
		iconStyle: `color: ${customizations?.icon_color || '#6b7280'};`,
		secondaryTextStyle: `color: ${customizations?.secondary_text_color || '#333333'};`,
		separatorColor: 'rgba(0, 0, 0, 0.3)',
	};

	function goBack() {
		goto('/');
	}

	// Vérifier si au moins une politique est définie
	$: hasAnyPolicy = policies?.terms_and_conditions || policies?.return_policy || policies?.delivery_policy || policies?.payment_terms || policies?.legal_notice || policies?.privacy_policy;
</script>

<svelte:head>
	<title>Politiques de ventes - {shop.name}</title>
	<meta
		name="description"
		content="Politiques de ventes de {shop.name}. Consultez nos conditions générales de vente, politique de retour, livraison et paiement."
	/>
	<meta
		name="keywords"
		content="politiques de ventes, conditions générales, {shop.name}, retour, livraison, paiement"
	/>
	<meta property="og:title" content="Politiques de ventes - {shop.name}" />
	<meta
		property="og:description"
		content="Politiques de ventes de {shop.name}"
	/>
	<meta property="og:type" content="website" />
	<meta property="og:url" content={$page.url.href} />
</svelte:head>

<div
	class="flex min-h-screen flex-col overflow-x-hidden"
	style="background-color: {customStyles.background}; background-image: {customStyles.backgroundImage}; background-size: cover; background-position: center; background-repeat: no-repeat;"
>
	<!-- Header with logo and information - Design moderne -->
	<header class="relative px-4 py-6 text-center sm:py-8 md:py-12">
		<!-- Réseaux sociaux - Top right -->
		{#if shop && (shop.instagram || shop.tiktok || shop.website)}
			<SocialMediaIcons {shop} iconStyle={customStyles.iconStyle} />
		{/if}
		<!-- Back button - Top left -->
		<button
			on:click={goBack}
			class="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-white/60 px-3 py-2 text-sm font-medium shadow-sm backdrop-blur-sm transition-all duration-300 hover:bg-white/80 hover:shadow-sm sm:left-6 sm:top-6"
			style={`color: ${customizations?.secondary_text_color || '#6b7280'}; font-weight: 500; letter-spacing: -0.01em;`}
		>
			<ArrowLeft class="h-4 w-4" />
			<span class="hidden sm:inline">Retour</span>
		</button>

		<!-- Logo - Design moderne sans bordure -->
		<div class="mb-4 flex justify-center">
			{#if shop.logo_url}
				<div
					class="relative h-20 w-20 overflow-hidden rounded-full bg-white p-2.5 shadow-sm transition-transform duration-300 hover:scale-105 sm:h-24 sm:w-24 sm:p-3 md:h-28 md:w-28"
				>
					<img
						src={shop.logo_url}
						alt={shop.name}
						class="h-full w-full object-contain"
					/>
				</div>
			{:else}
				<div
					class="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#BB91A4]/30 to-white shadow-sm sm:h-24 sm:w-24 md:h-28 md:w-28"
				>
					<span
						class="text-2xl font-semibold text-neutral-700 sm:text-3xl md:text-4xl"
						style="font-weight: 600;"
					>
						{shop.name.charAt(0).toUpperCase()}
					</span>
				</div>
			{/if}
		</div>

		<!-- Shop name - Charte typographique -->
		<h1
			class="mb-3 text-2xl font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-3xl"
			style="font-weight: 600; letter-spacing: -0.03em;"
		>
			{shop.name}
		</h1>

		<!-- Page title - Charte typographique avec couleur custom -->
		<h2
			class="text-lg font-medium leading-[110%] tracking-tight sm:text-xl"
			style={`font-weight: 500; letter-spacing: -0.02em; color: ${customizations?.button_color || '#BC90A5'};`}
		>
			Politiques de ventes
		</h2>
	</header>

	<!-- Separator -->
	<div class="px-4">
		<div class="mx-auto mb-6 max-w-7xl sm:mb-8">
			<div class="border-t" style="border-color: rgba(0, 0, 0, 0.1);"></div>
		</div>
	</div>

	<!-- Main content - Design style marketing -->
	<div class="px-4 pb-6 sm:pb-8 md:px-6 lg:px-8">
		<div class="mx-auto max-w-4xl">
			{#if hasAnyPolicy}
				<div class="space-y-8">
					<!-- Conditions générales de vente -->
					{#if policies.terms_and_conditions}
						<div id="cgv" class="scroll-mt-6 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm sm:rounded-2xl sm:p-8">
							<div class="mb-4 flex items-center gap-3">
								<FileText
									class="h-5 w-5 sm:h-6 sm:w-6"
									style={`color: ${customizations?.button_color || '#BC90A5'};`}
								/>
								<h3
									class="text-lg font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-xl"
									style="font-weight: 600; letter-spacing: -0.02em;"
								>
									Conditions générales de vente
								</h3>
							</div>
							<p
								class="whitespace-pre-wrap text-sm leading-[175%] text-neutral-600 sm:text-base"
								style="font-weight: 300;"
							>
								{policies.terms_and_conditions}
							</p>
						</div>
					{/if}

					<!-- Politique de retour -->
					{#if policies.return_policy}
						<div id="retours" class="scroll-mt-6 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm sm:rounded-2xl sm:p-8">
							<div class="mb-4 flex items-center gap-3">
								<FileText
									class="h-5 w-5 sm:h-6 sm:w-6"
									style={`color: ${customizations?.button_color || '#BC90A5'};`}
								/>
								<h3
									class="text-lg font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-xl"
									style="font-weight: 600; letter-spacing: -0.02em;"
								>
									Politique de retour et remboursement
								</h3>
							</div>
							<p
								class="whitespace-pre-wrap text-sm leading-[175%] text-neutral-600 sm:text-base"
								style="font-weight: 300;"
							>
								{policies.return_policy}
							</p>
						</div>
					{/if}

					<!-- Politique de livraison -->
					{#if policies.delivery_policy}
						<div id="livraison" class="scroll-mt-6 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm sm:rounded-2xl sm:p-8">
							<div class="mb-4 flex items-center gap-3">
								<FileText
									class="h-5 w-5 sm:h-6 sm:w-6"
									style={`color: ${customizations?.button_color || '#BC90A5'};`}
								/>
								<h3
									class="text-lg font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-xl"
									style="font-weight: 600; letter-spacing: -0.02em;"
								>
									Politique de livraison et retrait
								</h3>
							</div>
							<p
								class="whitespace-pre-wrap text-sm leading-[175%] text-neutral-600 sm:text-base"
								style="font-weight: 300;"
							>
								{policies.delivery_policy}
							</p>
						</div>
					{/if}

					<!-- Conditions de paiement -->
					{#if policies.payment_terms}
						<div id="paiement" class="scroll-mt-6 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm sm:rounded-2xl sm:p-8">
							<div class="mb-4 flex items-center gap-3">
								<FileText
									class="h-5 w-5 sm:h-6 sm:w-6"
									style={`color: ${customizations?.button_color || '#BC90A5'};`}
								/>
								<h3
									class="text-lg font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-xl"
									style="font-weight: 600; letter-spacing: -0.02em;"
								>
									Conditions de paiement
								</h3>
							</div>
							<p
								class="whitespace-pre-wrap text-sm leading-[175%] text-neutral-600 sm:text-base"
								style="font-weight: 300;"
							>
								{policies.payment_terms}
							</p>
						</div>
					{/if}
					{#if policies.legal_notice}
						<div id="mentions" class="scroll-mt-6 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm sm:rounded-2xl sm:p-8">
							<div class="mb-4 flex items-center gap-3">
								<FileText
									class="h-5 w-5 sm:h-6 sm:w-6"
									style={`color: ${customizations?.button_color || '#BC90A5'};`}
								/>
								<h3
									class="text-lg font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-xl"
									style="font-weight: 600; letter-spacing: -0.02em;"
								>
									Mentions légales
								</h3>
							</div>
							<p
								class="whitespace-pre-wrap text-sm leading-[175%] text-neutral-600 sm:text-base"
								style="font-weight: 300;"
							>
								{policies.legal_notice}
							</p>
						</div>
					{/if}
					{#if policies.privacy_policy}
						<div id="confidentialite" class="scroll-mt-6 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm sm:rounded-2xl sm:p-8">
							<div class="mb-4 flex items-center gap-3">
								<FileText
									class="h-5 w-5 sm:h-6 sm:w-6"
									style={`color: ${customizations?.button_color || '#BC90A5'};`}
								/>
								<h3
									class="text-lg font-semibold leading-[110%] tracking-tight text-neutral-900 sm:text-xl"
									style="font-weight: 600; letter-spacing: -0.02em;"
								>
									Politique de confidentialité
								</h3>
							</div>
							<p
								class="whitespace-pre-wrap text-sm leading-[175%] text-neutral-600 sm:text-base"
								style="font-weight: 300;"
							>
								{policies.privacy_policy}
							</p>
						</div>
					{/if}
				</div>
			{:else}
				<div class="py-12 text-center sm:py-16">
					<p
						class="text-base leading-[180%] text-neutral-600 sm:text-lg"
						style="font-weight: 300; letter-spacing: -0.01em;"
					>
						Aucune politique de ventes n'est disponible pour le moment.
					</p>
				</div>
			{/if}
		</div>
	</div>

	<!-- Footer -->
	<ClientFooter {customizations} shopSlug={undefined} hasPolicies={$page.data.hasPolicies} />
</div>

