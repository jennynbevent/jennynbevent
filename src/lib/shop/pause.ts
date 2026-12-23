/**
 * Boutique en pause : les articles restent visibles, mais personne ne peut commander.
 * Réouverture automatique à la date choisie.
 */
export type ShopPause = { on: boolean; until: string | null; message: string };

export function readPause(raw: unknown): ShopPause {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
	const until = typeof r.until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.until) ? r.until : null;
	return { on: r.on === true, until, message: typeof r.message === 'string' ? r.message.slice(0, 300) : '' };
}

function todayParis(): string {
	const p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
	const g = (t: string) => p.find((x) => x.type === t)?.value || '';
	return `${g('year')}-${g('month')}-${g('day')}`;
}

/** En pause maintenant ? (rouvre tout seul le jour de la réouverture) */
export function isPaused(p: ShopPause | null | undefined): boolean {
	if (!p?.on) return false;
	return !p.until || todayParis() < p.until;
}

/** « 5 janvier » */
export function pauseDateLabel(until: string | null): string {
	if (!until) return '';
	const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
	const [y, m, d] = until.split('-').map(Number);
	return `${d} ${MOIS[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`;
}

export const PAUSED_ERROR = 'La boutique est en pause : les commandes sont fermées pour le moment.';

/** Lecture côté serveur (colonne absente = jamais en pause) */
export async function loadShopPause(admin: any, shopId: string): Promise<ShopPause> {
	try {
		const { data, error } = await admin.from('shops').select('shop_pause').eq('id', shopId).single();
		if (error) return readPause(null);
		return readPause(data?.shop_pause);
	} catch {
		return readPause(null);
	}
}
