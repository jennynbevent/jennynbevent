/**
 * Le client a cliqué sur « C'est compris » pour payer par PayPal (ou Revolut / Wero) :
 * la commande en attente apparaît alors dans « Non finalisée » du tableau de bord.
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	try {
		const body = await request.json().catch(() => ({}));
		const ref = String(body?.ref || '').trim();
		if (!ref || ref.length > 64) return json({ ok: false }, { status: 400 });
		const admin = locals.supabaseServiceRole as any;
		const { data: pending } = await admin.from('pending_orders').select('id, order_data').eq('order_ref', ref).maybeSingle();
		if (!pending || pending.order_data?.kind === 'cart_item') return json({ ok: false });
		if (!pending.order_data?.paypal_intent) {
			await admin
				.from('pending_orders')
				.update({ order_data: { ...pending.order_data, paypal_intent: true, paypal_intent_at: new Date().toISOString() } })
				.eq('id', pending.id);
		}
		return json({ ok: true });
	} catch (e) {
		console.error('[paypal-intent]', e);
		return json({ ok: false }, { status: 500 });
	}
};
