import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { loadShopCatalog } from '$lib/utils/catalog/catalog-loader';

export const load: PageServerLoad = async ({ locals, setHeaders, parent }) => {
	try {
		const { shopId } = await parent();
		if (!shopId) {
			return { notFound: true };
		}

		const { data: shopInfo, error: shopError } = await (locals.supabaseServiceRole as any)
			.from('shops')
			.select('is_active')
			.eq('id', shopId)
			.single();

		if (shopError || !shopInfo) {
			return { notFound: true };
		}

		const isShopVisible = shopInfo.is_active;
		if (!isShopVisible) {
			return { notFound: true };
		}

		const catalogData = await loadShopCatalog(locals.supabaseServiceRole as any, shopId);

		// « Nos réalisations » (table ajoutée séparément : ignorée si absente)
		let creations: Array<{ id: string; image_url: string; title: string | null; subtitle: string | null }> = [];
		{
			const { data, error: crError } = await (locals.supabaseServiceRole as any)
				.from('shop_creations')
				.select('id, image_url, title, subtitle')
				.eq('shop_id', shopId)
				.order('display_order', { ascending: true });
			if (!crError && data) creations = data;
			if (creations.length) {
				const { data: det, error: detError } = await (locals.supabaseServiceRole as any)
					.from('shop_creations')
					.select('id, description, text_align, creation_date')
					.eq('shop_id', shopId);
				if (!detError && det) {
					const byId = new Map(det.map((d: any) => [d.id, d]));
					creations = creations.map((c: any) => ({ ...c, ...((byId.get(c.id) as any) || {}) }));
				}
			}
		}

		// Pas d'ISR : une seule boutique, données toujours fraîches
		setHeaders({ 'Cache-Control': 'public, max-age=0, must-revalidate' });

		return {
			shop: catalogData.shop,
			categories: catalogData.categories,
			products: catalogData.products,
			faqs: catalogData.faqs,
			heroProductIds: catalogData.heroProductIds || [],
			creations,
			isShopActive: isShopVisible
		};
	} catch (err) {
		console.error('[/] Error loading shop:', err);
		if (err instanceof Error && err.message.includes('404')) {
			throw err;
		}
		throw error(500, 'Erreur lors du chargement de la boutique. Veuillez réessayer plus tard.');
	}
};
