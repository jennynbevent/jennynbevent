/** Gestion de stock : utilitaires partagés (serveur + navigateur) */

export type StockInfo = { track: boolean; quantity: number; alert: number };

/** Quantité commandée sur une ligne : « Quantité avec prix dégressifs » sinon 1 */
export function lineQuantity(customizationData: unknown): number {
	if (!customizationData || typeof customizationData !== 'object') return 1;
	for (const v of Object.values(customizationData as Record<string, any>)) {
		if (v && typeof v === 'object' && Number(v.quantity) > 0) return Math.floor(Number(v.quantity));
	}
	return 1;
}

/** Ce que voit le client : rien, « Plus que X en stock » ou « Rupture de stock » */
export function stockState(s: StockInfo | null | undefined): 'none' | 'low' | 'out' {
	if (!s || !s.track) return 'none';
	if (s.quantity <= 0) return 'out';
	if (s.quantity <= Math.max(0, s.alert)) return 'low';
	return 'none';
}
