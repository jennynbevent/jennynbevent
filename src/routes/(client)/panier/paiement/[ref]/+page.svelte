<script lang="ts">
	import { page } from '$app/stores';
	import { enhance } from '$app/forms';
	import { ArrowLeft, Copy, Check, AlertCircle, Lock } from 'lucide-svelte';
	import CardLogos from '$lib/components/ui/card-logos.svelte';
	import { ClientFooter } from '$lib/components';

	export let data;
	$: customizations = $page.data.customizations;
	$: buttonStyle = `background-color: ${customizations?.button_color || '#BC90A5'}; color: ${customizations?.button_text_color || '#ffffff'};`;

	const formatPrice = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n);
	const providerName: Record<string, string> = { stripe: 'Carte bancaire', paypal: 'PayPal', wero: 'Wero', revolut: 'Revolut' };

	$: stripe = data.paymentLinks.find((p: any) => p.provider_type === 'stripe');
	$: others = data.paymentLinks.filter((p: any) => p.provider_type !== 'stripe');

	let cardLoading = false;
	let errorText = '';
	let chosen: { provider_type: string; payment_identifier: string } | null = null;
	let copied = false;
	let accepted = false; // consigne « J'ai payé » lue avant de payer avec PayPal / Wero / Revolut
	let refCopied = false;
	$: pink = customizations?.button_color || '#BC90A5';
	const LOGOS: Record<string, string> = { paypal: '/payments_logo/paypal_logo.svg', revolut: '/payments_logo/revolut_logo.svg', wero: '/payments_logo/wero_logo.svg' };
	async function copyRef() {
		try {
			await navigator.clipboard.writeText(data.ref);
			refCopied = true;
			setTimeout(() => (refCopied = false), 2000);
		} catch {
			/* copie impossible */
		}
	}

	function manualLink(p: { provider_type: string; payment_identifier: string }) {
		const id = p.payment_identifier.replace(/^@/, '');
		if (p.provider_type === 'paypal') return `https://paypal.me/${id}/${data.total}EUR`;
		if (p.provider_type === 'revolut') return `https://revolut.me/${id}?amount=${Math.round(data.total * 100)}`;
		return null;
	}

	function choose(p: { provider_type: string; payment_identifier: string }) {
		chosen = p;
		const link = manualLink(p);
		if (link) window.open(link, '_blank', 'noopener');
		else if (p.provider_type === 'wero') copyId();
	}

	async function copyId() {
		if (!chosen) return;
		try {
			await navigator.clipboard.writeText(chosen.payment_identifier);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			/* copie impossible */
		}
	}
</script>

<svelte:head>
	<title>Paiement - {data.shop.name}</title>
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&display=swap" rel="stylesheet" />
</svelte:head>

<div class="min-h-screen bg-[#fafafa] text-neutral-800">
	<header class="relative border-b border-black/[0.08] px-5 pb-4 pt-5 text-center">
		<a href="/panier" class="absolute left-4 top-5 flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-neutral-600 hover:bg-black/[0.04]">
			<ArrowLeft class="h-4 w-4" /> Panier
		</a>
		<a href="/" class="inline-flex flex-col items-center">
			{#if data.shop.logo_url}<img src={data.shop.logo_url} alt={data.shop.name} class="h-12 w-12 rounded-full object-cover shadow-sm" />{/if}
			<span class="serif mt-1.5 text-2xl tracking-wide">JNB EVENT</span>
		</a>
	</header>

	<main class="mx-auto grid max-w-5xl gap-8 px-5 pb-16 pt-8 lg:grid-cols-[1fr_1fr]">
		<section>
			<h1 class="serif mb-4 text-4xl">Paiement</h1>
			<div class="space-y-1 rounded-2xl border bg-white p-4">
				{#each data.items as it}
					<div class="flex items-start gap-3 border-b py-2.5 last:border-b-0">
						{#if it.image}<img src={it.image} alt="" class="h-12 w-12 shrink-0 rounded-lg object-cover" />{:else}<div class="h-12 w-12 shrink-0 rounded-lg bg-[#F3E6EA]"></div>{/if}
						<div class="min-w-0 flex-1 text-sm">
							<p class="font-semibold">{it.name}</p>
							<p class="text-[12.5px] text-neutral-500">{it.mode === 'email' ? '✉️ Par e-mail · sous 48 h' : data.relay ? '📦 Envoi Colissimo' : '📍 Retrait à Andrésy'}</p>
						</div>
						<span class="text-sm font-semibold">{formatPrice(it.price)}</span>
					</div>
				{/each}
				{#if data.relay}
					<div class="flex items-start justify-between gap-3 pt-2 text-sm text-neutral-600">
						<span>📦 {data.relay.kind === 'point' ? 'Point retrait La Poste' : 'Livraison à domicile'} · Colissimo<br /><span class="text-[12.5px]">{data.relay.kind === 'point' ? `${data.relay.name} · ` : ''}{data.relay.address}, {data.relay.zip} {data.relay.city}</span></span>
						<span class="shrink-0 font-semibold text-neutral-800">{data.shippingFee > 0 ? formatPrice(data.shippingFee) : 'Offerte'}</span>
					</div>
				{:else if data.pickupDate}
					<p class="pt-2 text-sm text-neutral-600">📍 Retrait le {new Date(data.pickupDate + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}{data.pickupTime ? ' à ' + data.pickupTime.slice(0, 5) : ''}</p>
				{/if}
				<div class="flex justify-between border-t pt-3 text-base font-semibold" style={`color: ${customizations?.button_color || '#BC90A5'};`}>
					<span>Total à payer</span><span>{formatPrice(data.total)}</span>
				</div>
			</div>
		</section>

		<section class="space-y-4 lg:pt-16">
			{#if data.cancelled}
				<p class="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Le paiement a été annulé. Vous pouvez réessayer.</p>
			{/if}

			<div class="space-y-4 rounded-2xl border bg-white p-5 sm:p-6">
				<h2 class="text-lg font-semibold text-neutral-900">Choisissez votre moyen de paiement</h2>

				{#if stripe}
					<form
						method="POST"
						action="?/card"
						class="space-y-2"
						use:enhance={() => {
							cardLoading = true;
							errorText = '';
							return async ({ result }) => {
								if (result.type === 'success' && result.data?.checkoutUrl) {
									window.location.href = String(result.data.checkoutUrl);
									return;
								}
								cardLoading = false;
								errorText = result.type === 'failure' ? String(result.data?.error || 'Erreur') : 'Erreur, merci de réessayer.';
							};
						}}
					>
						<p class="text-sm font-medium text-neutral-700">Paiement par carte bancaire :</p>
						<button type="submit" disabled={cardLoading} class="flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-medium shadow-sm transition hover:opacity-90 disabled:opacity-60" style={buttonStyle}>
							{cardLoading ? 'Redirection…' : 'Carte bancaire'}
							{#if !cardLoading}<CardLogos />{/if}
						</button>
						<p class="flex items-center justify-center gap-1.5 text-xs text-neutral-500"><Lock class="h-3.5 w-3.5" />Paiement sécurisé. Votre commande est confirmée immédiatement.</p>
					</form>
				{/if}

				{#if others.length}
					{#if stripe}
						<div class="flex items-center gap-4 py-1">
							<div class="flex-1 border-t" style="border-color: rgba(0, 0, 0, 0.1);"></div>
							<span class="text-sm text-neutral-500">ou</span>
							<div class="flex-1 border-t" style="border-color: rgba(0, 0, 0, 0.1);"></div>
						</div>
					{/if}

					<p class="text-sm font-medium text-neutral-700">Paiement par {others.map((p) => providerName[p.provider_type] || p.provider_type).join(' ou ')} :</p>
					{#if !accepted}
						<!-- Consigne lue AVANT de payer : revenir cliquer sur « J'ai payé » -->
						<div class="rounded-2xl border p-5" style={`border-color: ${pink}; background-color: ${pink}14;`}>
							<div class="mb-4 flex items-center justify-center gap-3">
								{#each others as p}
									<div class="flex h-14 w-14 items-center justify-center rounded-xl border border-neutral-200 bg-white p-2 shadow-sm">
										{#if LOGOS[p.provider_type]}<img src={LOGOS[p.provider_type]} alt={providerName[p.provider_type]} class="h-full w-full object-contain" />{:else}<span class="text-xs font-semibold">{providerName[p.provider_type] || p.provider_type}</span>{/if}
									</div>
								{/each}
							</div>
							<div class="flex items-start gap-3">
								<AlertCircle class="mt-0.5 h-5 w-5 shrink-0" style={`color: ${pink};`} />
								<p class="text-sm font-semibold" style="color: #6B4254;">Important pour le paiement {others.map((p) => providerName[p.provider_type] || p.provider_type).join(' ou ')} : après avoir payé, revenez sur cette page et cliquez sur "J'ai payé" pour finaliser votre commande.</p>
							</div>
							<button type="button" on:click={() => { accepted = true; fetch('/api/paypal-intent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: data.ref }) }).catch(() => {}); }} class="mt-4 w-full rounded-xl px-4 py-3 text-sm font-medium shadow-sm transition hover:opacity-90" style={buttonStyle}>C'est compris</button>
						</div>
					{:else}
						<!-- Paiement en 3 étapes -->
						<div class="rounded-xl border bg-white p-6 shadow-sm">
							<div class="space-y-4">

							<div class="rounded-lg border-2 border-dashed border-neutral-200 bg-neutral-50 p-4">
								<div class="mb-3 flex items-center gap-2">
									<span class="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white" style={`background-color: ${pink};`}>1</span>
									<span class="text-sm font-semibold text-neutral-900">Copiez la référence de commande</span>
								</div>
								<div class="flex items-center gap-2">
									<code class="flex-1 rounded-lg bg-white px-3 py-2 text-center font-mono text-sm font-semibold text-neutral-900 shadow-sm">{data.ref}</code>
									<button type="button" on:click={copyRef} aria-label="Copier la référence" class="flex h-9 w-10 shrink-0 items-center justify-center rounded-lg border bg-white" style={refCopied ? buttonStyle : ''}>
										{#if refCopied}<Check class="h-4 w-4" />{:else}<Copy class="h-4 w-4" />{/if}
									</button>
								</div>
								<p class="mt-2 text-xs text-neutral-600">Vous devrez coller cette référence lors du paiement</p>
							</div>

							<div class="rounded-lg border-2 border-dashed border-neutral-200 bg-neutral-50 p-4">
								<div class="mb-3 flex items-center gap-2">
									<span class="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white" style={`background-color: ${pink};`}>2</span>
									<span class="text-sm font-semibold text-neutral-900">Ouvrir {others.length > 1 ? 'le moyen de paiement' : providerName[others[0].provider_type] || others[0].provider_type} et payer</span>
								</div>
								<div class="space-y-2">
									{#each others as p}
										{@const isPaypal = p.provider_type === 'paypal'}
										{@const isRevolut = p.provider_type === 'revolut'}
										{@const isWero = p.provider_type === 'wero'}
										<button
											type="button"
											on:click={() => choose(p)}
											class="flex h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium shadow-sm transition hover:opacity-90"
											style={isPaypal ? 'background-color: #ffd140; color: #000;' : isRevolut ? 'background-color: #000; color: #fff;' : 'background-color: #fff; color: #000; border: 1px solid #e5e7eb;'}
										>
											{#if isPaypal}<img src={LOGOS.paypal} alt="PayPal" class="h-5 w-auto" />
											{:else if isRevolut}<img src={LOGOS.revolut} alt="Revolut" class="h-4 w-auto" style="filter: brightness(0) invert(1);" />
											{:else if isWero}<img src={LOGOS.wero} alt="Wero" class="h-5 w-auto" />
											{:else}{providerName[p.provider_type] || p.provider_type}{/if}
										</button>
										{#if isWero && chosen?.provider_type === 'wero'}
											<div class="flex items-center justify-between rounded-lg border bg-white px-3 py-2 text-sm">
												<span>Envoyez {formatPrice(data.total)} avec Wero à <strong>{p.payment_identifier}</strong></span>
												<button type="button" on:click={copyId} aria-label="Copier">{#if copied}<Check class="h-4 w-4 text-green-600" />{:else}<Copy class="h-4 w-4 text-neutral-500" />{/if}</button>
											</div>
										{/if}
									{/each}
								</div>
								{#if chosen && manualLink(chosen)}<p class="mt-2 text-xs text-neutral-600">La page de paiement ne s'est pas ouverte ? <a href={manualLink(chosen)} target="_blank" rel="noopener noreferrer" class="underline">Ouvrir la page</a></p>{/if}
							</div>

							<div class="rounded-lg border-2 border-dashed border-neutral-200 bg-neutral-50 p-4">
								<div class="mb-3 flex items-center gap-2">
									<span class="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white" style={`background-color: ${pink};`}>3</span>
									<span class="text-sm font-semibold text-neutral-900">Confirmer votre paiement</span>
								</div>
								<p class="mb-3 text-xs text-neutral-600">Une fois le paiement effectué, cliquez sur le bouton ci-dessous pour finaliser votre commande.</p>
								<form method="POST" action="?/manual" use:enhance>
									<input type="hidden" name="provider" value={(chosen || others[0]).provider_type} />
									<button type="submit" class="w-full rounded-lg px-4 py-3 text-sm font-medium shadow-sm" style={buttonStyle}>J'ai payé</button>
								</form>
							</div>
							</div>
						</div>
					{/if}
				{/if}
			</div>

			{#if errorText || $page.form?.error}<p class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorText || $page.form?.error}</p>{/if}
		</section>
	</main>

	<ClientFooter {customizations} shopSlug={undefined} hasPolicies={$page.data.hasPolicies} />
</div>

<style>
	.serif {
		font-family: 'Cormorant Garamond', Georgia, serif;
		letter-spacing: -0.01em;
	}
</style>
