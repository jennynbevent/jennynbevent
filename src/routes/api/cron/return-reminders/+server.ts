import { json, error } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import { PUBLIC_SUPABASE_URL } from '$env/static/public';
import { Resend } from 'resend';
import { ReturnReminderEmail } from '$lib/emails/return-reminder';
import { getShopColorFromShopId } from '$lib/emails/helpers';
import { getRentalInfo, formatRentalMoment } from '$lib/utils/rental';
import type { RequestHandler } from './$types';

/**
 * Lancé chaque matin par Vercel (voir vercel.json) :
 * rappel au client la veille du retour d'une location
 * (seulement pour les articles où « Envoyer un rappel » est coché).
 */
export const GET: RequestHandler = async ({ request }) => {
	const secret = (env.CRON_SECRET || '').trim();
	const auth = request.headers.get('authorization') || '';
	const ua = request.headers.get('user-agent') || '';
	if (secret ? auth !== `Bearer ${secret}` : !ua.includes('vercel-cron')) throw error(401, 'Non autorisé');

	const key = (env.RESEND_API_KEY || '').trim();
	if (!key) return json({ ok: false, reason: 'RESEND_API_KEY manquante' });
	const resend = new Resend(key);
	const admin = createClient(PUBLIC_SUPABASE_URL, env.PRIVATE_SUPABASE_SERVICE_ROLE ?? '', { auth: { persistSession: false } });

	// Demain (heure de Paris)
	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
	const t = new Date(today + 'T12:00:00Z');
	t.setUTCDate(t.getUTCDate() + 1);
	const tomorrow = t.toISOString().slice(0, 10);

	const { data: products, error: pErr } = await admin.from('products').select('id').eq('return_reminder', true);
	if (pErr) return json({ ok: false, error: pErr.message });
	const ids = (products || []).map((p: any) => p.id);
	if (!ids.length) return json({ ok: true, sent: 0 });

	const { data: orders, error: oErr } = await admin
		.from('orders')
		.select('id, shop_id, customer_name, customer_email, product_name, pickup_date_end, customization_data, return_reminder_sent')
		.in('product_id', ids)
		.eq('pickup_date_end', tomorrow)
		.in('status', ['to_verify', 'confirmed', 'ready', 'completed'])
		.eq('return_reminder_sent', false)
		.limit(200);
	if (oErr) return json({ ok: false, error: oErr.message });

	let sent = 0;
	for (const o of orders || []) {
		if (!o.customer_email) continue;
		try {
			const info = getRentalInfo(o.customization_data);
			const shopColor = await getShopColorFromShopId(admin as any, o.shop_id);
			const { error: sendErr } = await resend.emails.send({
				from: 'Jennynbevent <contact@jennynbevent.com>',
				to: [o.customer_email],
				subject: `Rappel : retour de votre location demain – ${o.product_name}`,
				html: ReturnReminderEmail({
					customerName: o.customer_name || '',
					productName: o.product_name || 'votre location',
					units: info?.units || 1,
					returnMoment: formatRentalMoment(o.pickup_date_end, info?.returnTime),
					caution: info?.caution || 0,
					shopColor
				})
			});
			if (sendErr) throw sendErr;
			await admin.from('orders').update({ return_reminder_sent: true }).eq('id', o.id);
			sent++;
		} catch (e) {
			console.error('[cron return-reminders]', o.id, e);
		}
	}
	return json({ ok: true, sent });
};
