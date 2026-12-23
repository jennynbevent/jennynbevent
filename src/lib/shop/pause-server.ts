import { env } from '$env/dynamic/private';
import { getSingleShop } from '$lib/shop';
import { loadShopPause, isPaused } from './pause';

/** La boutique est-elle en pause maintenant ? (blocage des commandes côté serveur) */
export async function shopIsPausedNow(admin: any): Promise<boolean> {
	try {
		const id = (env as Record<string, string | undefined>).PUBLIC_SINGLE_SHOP_ID ?? null;
		const shop = await getSingleShop(admin, id);
		if (!shop) return false;
		return isPaused(await loadShopPause(admin, shop.id));
	} catch {
		return false;
	}
}
