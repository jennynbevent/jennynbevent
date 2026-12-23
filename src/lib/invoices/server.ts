import { buildInvoiceData, INVOICE_PREFIX, type InvoiceData } from './build';
import { renderInvoicePdf } from './pdf';

export type InvoiceRow = { id: string; number: string; data: InvoiceData; total: number; created_at: string; sent_at: string | null; sent_to: string | null };

/** Facture déjà créée pour cette commande (ou son panier) */
export async function findInvoice(admin: any, shopId: string, orderId: string): Promise<InvoiceRow | null> {
	try {
		const { data, error } = await admin
			.from('invoices')
			.select('id, number, data, total, created_at, sent_at, sent_to')
			.eq('shop_id', shopId)
			.contains('order_ids', [orderId])
			.order('created_at', { ascending: false })
			.limit(1);
		if (error) return null; // SQL « factures » pas encore fait
		return (data?.[0] as InvoiceRow) || null;
	} catch {
		return null;
	}
}

/** Crée la facture (numéro suivant) ou renvoie celle qui existe déjà */
export async function createInvoiceFor(admin: any, shopId: string, orderId: string): Promise<{ invoice?: InvoiceRow; error?: string }> {
	const existing = await findInvoice(admin, shopId, orderId);
	if (existing) return { invoice: existing };
	const built = await buildInvoiceData(admin, shopId, orderId);
	if (!built) return { error: 'Commande introuvable ou pas encore payée.' };
	const { data, error } = await admin.rpc('create_invoice', {
		p_shop: shopId,
		p_key: built.key,
		p_ids: built.ids,
		p_data: built.data,
		p_total: built.data.total,
		p_prefix: INVOICE_PREFIX,
	});
	if (error) {
		console.error('[facture] création:', error);
		return { error: /create_invoice|invoices/.test(String(error.message)) ? 'Les factures ne sont pas encore activées : lance d’abord le SQL « factures » dans Supabase.' : 'La facture n’a pas pu être créée. Réessaie.' };
	}
	const row = (Array.isArray(data) ? data[0] : data) as InvoiceRow;
	return { invoice: row };
}

export async function loadLogo(fetchFn: typeof fetch): Promise<Uint8Array | null> {
	try {
		const r = await fetchFn('/icons/jnb-512.png');
		if (r.ok) return new Uint8Array(await r.arrayBuffer());
	} catch {
		/* sans logo */
	}
	return null;
}

export async function invoicePdf(inv: InvoiceRow, fetchFn: typeof fetch) {
	return renderInvoicePdf(inv.data, inv.number, await loadLogo(fetchFn));
}
