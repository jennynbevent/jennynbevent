/**
 * Tableau de bord : un panier (plusieurs articles payés ensemble) = une seule ligne.
 * Chaque article garde son propre statut.
 */

type Row = { id: string; status: string | null; cart_ref?: string | null; total_amount?: number | null };

export type CartGroup<T extends Row> = { key: string; first: T; items: T[]; isCart: boolean };

/** Regroupe les articles d'un même panier (l'ordre de la liste est conservé) */
export function groupByCart<T extends Row>(list: T[]): CartGroup<T>[] {
	const out: CartGroup<T>[] = [];
	const byRef = new Map<string, CartGroup<T>>();
	for (const o of list) {
		const ref = o.cart_ref || null;
		if (ref && byRef.has(ref)) {
			const g = byRef.get(ref)!;
			g.items.push(o);
			g.isCart = true;
			continue;
		}
		const g: CartGroup<T> = { key: ref || o.id, first: o, items: [o], isCart: false };
		if (ref) byRef.set(ref, g);
		out.push(g);
	}
	return out;
}

// Du plus urgent au moins urgent
const URGENCY = ['to_verify', 'pending', 'quoted', 'confirmed', 'ready', 'completed', 'refused'];

/** Statut à afficher pour un panier : le plus urgent, et combien d'articles sont partis */
export function cartSummary(items: Row[]): { status: string; shipped: number; count: number; total: number } {
	let status = 'refused';
	for (const it of items) {
		const s = it.status || 'pending';
		const i = URGENCY.indexOf(s);
		if (i >= 0 && i < URGENCY.indexOf(status) && !(s === 'refused')) status = s;
	}
	if (items.every((i) => i.status === 'refused')) status = 'refused';
	const shipped = items.filter((i) => i.status === 'ready' || i.status === 'completed').length;
	const total = Math.round(items.reduce((t, i) => t + (Number(i.total_amount) || 0), 0) * 100) / 100;
	return { status, shipped, count: items.length, total };
}
