/**
 * Factures : contenu figé au moment de la création (il ne change plus ensuite).
 */
import { optionLines } from '$lib/cart/options';
import { PICKUP_PHONE } from '$lib/utils/delivery';

export const INVOICE_PREFIX = 'JNB';

export const SELLER = {
	brand: 'Jnb event',
	tagline: 'Créations personnalisées pour vos événements',
	street: "5 Grand Rue de l'Hautil",
	city: '78570 Andrésy',
	email: 'contact@jennynbevent.com',
	phone: PICKUP_PHONE,
	legal: 'Jnb event est une marque de Jennifer NTAMBA, entrepreneur individuel (micro-entreprise) · Jenny NB',
	siret: '991 235 169 00018',
	vat: 'TVA non applicable, art. 293 B du CGI',
};

export type InvoiceLine = { name: string; details: string[]; qty: number; unit: number; total: number };
export type InvoiceData = {
	orderRef: string;
	issuedAt: string;
	client: { name: string; email: string; phone: string | null; address: string[] };
	lines: InvoiceLine[];
	shipping: { label: string; fee: number; shippedAt: string | null } | null;
	total: number;
	paid: number;
	method: 'carte' | 'paypal';
	paidAt: string | null;
};

// Champs de commande qui ne vont pas sur la facture
const HIDDEN = new Set(['Mode de remise', 'Caution', 'Reste à régler au retrait']);
const r2 = (n: number) => Math.round(n * 100) / 100;

function parseQty(cd: Record<string, any>): { key: string; qty: number; unit: number } | null {
	for (const [key, v] of Object.entries(cd || {})) {
		const s = String((v as any)?.value ?? '');
		const m = /^(\d+)\s*\(à\s*([\d\s.,]+)\s*€/.exec(s);
		if (m) return { key, qty: parseInt(m[1], 10), unit: Number(m[2].replace(/\s/g, '').replace(',', '.')) };
	}
	return null;
}

const ACTIVE = ['to_verify', 'confirmed', 'ready', 'completed'];

/** Rassemble la commande (ou tout le panier) en une facture */
export async function buildInvoiceData(admin: any, shopId: string, orderId: string) {
	const cols = 'id, status, cart_ref, order_ref, customer_name, customer_email, customer_phone, product_name, customization_data, total_amount, paid_amount, shipping_fee, shipping_relay, shipped_at, payment_provider, created_at, pickup_date, pickup_date_end';
	const { data: order } = await admin.from('orders').select(cols).eq('id', orderId).eq('shop_id', shopId).maybeSingle();
	if (!order) return null;
	let rows: any[] = [order];
	if (order.cart_ref) {
		const { data } = await admin.from('orders').select(cols).eq('shop_id', shopId).eq('cart_ref', order.cart_ref).order('created_at', { ascending: true });
		if (data?.length) rows = data;
	}
	rows = rows.filter((r) => ACTIVE.includes(r.status));
	if (!rows.length) return null;

	const lines: InvoiceLine[] = [];
	let shippingFee = 0;
	let relay: any = null;
	let shippedAt: string | null = null;
	for (const r of rows) {
		const fee = Number(r.shipping_fee) || 0;
		shippingFee += fee;
		if (r.shipping_relay) relay = r.shipping_relay;
		if (r.shipped_at && (!shippedAt || r.shipped_at > shippedAt)) shippedAt = r.shipped_at;
		// total_amount = prix de l'article seul ; la livraison est à part (shipping_fee)
		const amount = r2(Number(r.total_amount) || 0);
		const cd = (r.customization_data || {}) as Record<string, any>;
		const q = parseQty(cd);
		const shown: Record<string, any> = {};
		for (const [k, v] of Object.entries(cd)) if (!HIDDEN.has(k) && k !== q?.key) shown[k] = v;
		const details = optionLines(shown).slice(0, 6);
		if (q && q.qty > 0 && Math.abs(q.qty * q.unit - amount) < 0.05) lines.push({ name: r.product_name || 'Article', details, qty: q.qty, unit: q.unit, total: amount });
		else lines.push({ name: r.product_name || 'Article', details, qty: 1, unit: amount, total: amount });
	}

	const lineTotal = (r: any) => (Number(r.total_amount) || 0) + (Number(r.shipping_fee) || 0);
	const total = r2(rows.reduce((t, r) => t + lineTotal(r), 0));
	const paid = r2(rows.reduce((t, r) => t + (r.paid_amount != null ? Number(r.paid_amount) : lineTotal(r)), 0));
	const address: string[] = [];
	if (relay && relay.kind !== 'point') {
		if (relay.address) address.push(String(relay.address));
		if (relay.address2) address.push(String(relay.address2));
		address.push([relay.zip, relay.city].filter(Boolean).join(' '));
	}
	const data: InvoiceData = {
		orderRef: order.cart_ref || order.order_ref || String(order.id).slice(0, 8),
		issuedAt: new Date().toISOString(),
		client: { name: order.customer_name || '', email: order.customer_email || '', phone: order.customer_phone || null, address: address.filter(Boolean) },
		lines,
		shipping: relay ? { label: relay.kind === 'point' ? `Livraison en point retrait${relay.name ? ` · ${relay.name}` : ''}${relay.city ? `, ${relay.city}` : ''}` : 'Livraison à domicile', fee: r2(shippingFee), shippedAt } : null,
		total,
		paid: Math.min(paid, total),
		method: rows.some((r) => r.payment_provider === 'stripe') ? 'carte' : 'paypal',
		paidAt: rows[0].created_at || null,
	};
	return { data, key: order.cart_ref || order.id, ids: rows.map((r) => r.id) };
}
