/**
 * Gestion de stock (articles « Suivre le stock ») :
 *  - le stock baisse quand une commande est créée (payée par carte ou « J'ai payé »),
 *  - il remonte si la commande est refusée, annulée ou supprimée,
 *  - un e-mail « Stock bas » part quand l'article passe sous le seuil.
 * Tout est tolérant : si la commande SQL n'a pas été lancée, rien ne bloque.
 */
import { lineQuantity, type StockInfo } from './shared';
import { PUBLIC_SITE_URL } from '$env/static/public';

export { lineQuantity };

export async function readStock(admin: any, productIds: string[]): Promise<Record<string, StockInfo & { name: string }>> {
	const ids = [...new Set(productIds.filter(Boolean))];
	if (!ids.length) return {};
	const { data, error } = await admin
		.from('products')
		.select('id, name, track_stock, stock_quantity, stock_alert')
		.in('id', ids);
	if (error || !data) return {};
	const out: Record<string, StockInfo & { name: string }> = {};
	for (const p of data) {
		out[p.id] = {
			name: p.name,
			track: !!p.track_stock,
			quantity: Number(p.stock_quantity) || 0,
			alert: p.stock_alert == null ? 3 : Number(p.stock_alert) || 0
		};
	}
	return out;
}

/** Vérifie qu'il en reste assez. Renvoie un message d'erreur pour le client, ou null. */
export async function checkStock(
	admin: any,
	items: Array<{ product_id: string; quantity: number }>
): Promise<string | null> {
	const stock = await readStock(admin, items.map((i) => i.product_id));
	const need: Record<string, number> = {};
	for (const it of items) need[it.product_id] = (need[it.product_id] || 0) + Math.max(1, it.quantity || 1);
	for (const [id, qty] of Object.entries(need)) {
		const s = stock[id];
		if (!s || !s.track) continue;
		if (s.quantity <= 0) return `« ${s.name} » est en rupture de stock.`;
		if (qty > s.quantity) return `Il ne reste que ${s.quantity} « ${s.name} » en stock.`;
	}
	return null;
}

async function sendLowStockEmail(admin: any, productId: string, name: string, left: number, customerName?: string | null) {
	try {
		const { data: prod } = await admin.from('products').select('shop_id, shops(profile_id)').eq('id', productId).single();
		const profileId = prod?.shops?.profile_id;
		if (!profileId) return;
		const { data: profile } = await admin.from('profiles').select('email').eq('id', profileId).single();
		if (!profile?.email) return;
		const { EmailService } = await import('$lib/services/email-service');
		await EmailService.sendLowStock({
			to: profile.email,
			productName: name,
			left,
			customerName: customerName || null,
			editUrl: `${PUBLIC_SITE_URL}/dashboard/products/${productId}`
		});
	} catch (e) {
		console.error('[stock] email stock bas', e);
	}
}

/** Après création de commandes : baisse le stock des articles suivis */
export async function deductStockForOrders(admin: any, orderIds: string[]) {
	try {
		const ids = orderIds.filter(Boolean);
		if (!ids.length) return;
		const { data: orders, error } = await admin
			.from('orders')
			.select('id, product_id, customization_data, customer_name, stock_qty')
			.in('id', ids);
		if (error || !orders?.length) return;
		const stock = await readStock(admin, orders.map((o: any) => o.product_id));
		for (const o of orders) {
			const s = stock[o.product_id];
			if (!s || !s.track || Number(o.stock_qty) > 0) continue;
			const cd = o.customization_data || {};
			const mode = String(cd?.['Mode de remise']?.value || cd?.['Mode de remise'] || '');
			if (/e-mail|email/i.test(mode)) continue; // fichier envoyé par e-mail : pas de stock
			const qty = lineQuantity(cd);
			const { data: left, error: rpcError } = await admin.rpc('stock_adjust', { p_product: o.product_id, p_delta: -qty });
			if (rpcError) {
				console.error('[stock] adjust', rpcError);
				continue;
			}
			await admin.from('orders').update({ stock_qty: qty }).eq('id', o.id);
			const before = s.quantity;
			const after = Number(left) || 0;
			s.quantity = after;
			if (before > s.alert && after <= s.alert) {
				await sendLowStockEmail(admin, o.product_id, s.name, after, o.customer_name);
			}
		}
	} catch (e) {
		console.error('[stock] deduct', e);
	}
}

/** Commande refusée / annulée / supprimée : remet le stock */
export async function restoreStockForOrder(admin: any, orderId: string) {
	try {
		const { data: o, error } = await admin.from('orders').select('id, product_id, stock_qty').eq('id', orderId).single();
		if (error || !o || !(Number(o.stock_qty) > 0)) return;
		const { error: rpcError } = await admin.rpc('stock_adjust', { p_product: o.product_id, p_delta: Number(o.stock_qty) });
		if (rpcError) return;
		await admin.from('orders').update({ stock_qty: 0 }).eq('id', o.id);
	} catch (e) {
		console.error('[stock] restore', e);
	}
}
