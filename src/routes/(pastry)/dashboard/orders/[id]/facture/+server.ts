import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getUserPermissions } from '$lib/auth';
import { findInvoice, invoicePdf } from '$lib/invoices/server';

/** Télécharger la facture en PDF (réservé à la boutique) */
export const GET: RequestHandler = async ({ params, locals, fetch }) => {
	const { session } = await locals.safeGetSession();
	if (!session?.user) throw error(401, 'Non autorisé');
	const permissions = await getUserPermissions(session.user.id, locals.supabase);
	const shopId = (permissions as any)?.shopId;
	if (!shopId) throw error(403, 'Accès non autorisé');
	const inv = await findInvoice(locals.supabaseServiceRole, shopId, params.id);
	if (!inv) throw error(404, 'Pas encore de facture pour cette commande');
	const pdf = await invoicePdf(inv, fetch);
	return new Response(pdf, {
		headers: {
			'Content-Type': 'application/pdf',
			'Content-Disposition': `inline; filename="Facture-${inv.number}.pdf"`,
			'Cache-Control': 'private, no-store',
		},
	});
};
