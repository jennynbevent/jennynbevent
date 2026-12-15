/**
 * Panier en attente (client parti payer par PayPal) : affichage dans « Non finalisée ».
 */
import { REMISE_RETRAIT } from './options';
import { REMISE_DOMICILE, REMISE_POINT } from '$lib/delivery/settings';

const eur = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n || 0);

export function cartPendingView(cart: any) {
	const lines: any[] = Array.isArray(cart?.lines) ? cart.lines : [];
	const first = lines[0];
	const others = lines.length - 1;
	const isRelais = cart?.delivery === 'relais' && !!cart?.relay;
	const customization: Record<string, any> = {};
	lines.forEach((l, i) => {
		customization[`Article ${i + 1}`] = {
			value: `${l.product_name}${l.delivery_mode === 'email' ? ' (par e-mail)' : ''} — ${eur(l.total_amount)}`,
			type: 'short-text',
			price: 0
		};
	});
	if (lines.some((l) => l.delivery_mode !== 'email')) {
		customization['Mode de remise'] = {
			value: isRelais ? (cart.relay?.kind === 'point' ? REMISE_POINT : REMISE_DOMICILE) : REMISE_RETRAIT,
			type: 'short-text',
			price: 0
		};
	}
	if (isRelais && Number(cart.shipping_fee) > 0) {
		customization['Frais de livraison'] = { value: eur(Number(cart.shipping_fee)), type: 'short-text', price: 0 };
	}
	return {
		product_name: first
			? `${first.product_name}${others > 0 ? ` + ${others} autre${others > 1 ? 's' : ''} article${others > 1 ? 's' : ''}` : ''}`
			: 'Panier',
		image_url: first?.image_url || null,
		pickup_date: cart?.pickup_date || cart?.ship_date || null,
		customization_data: customization
	};
}
