/**
 * Location (articles « réservables ») : infos enregistrées dans customization_data
 * de la commande, réutilisées dans le tableau de bord, la page de paiement et les e-mails.
 */

export const RENTAL_MODE_LABEL = 'Retrait à Andrésy (78) · Location';
export const RENTAL_KEYS = {
	duration: 'Durée de location',
	returnTime: 'Heure de restitution',
	caution: 'Caution',
	balance: 'Reste à régler au retrait'
} as const;

export interface RentalInfo {
	days: number | null;
	unitPrice: number | null;
	durationLabel: string | null;
	returnTime: string | null;
	caution: number;
}

function entry(data: unknown, key: string): any {
	if (!data || typeof data !== 'object') return null;
	return (data as Record<string, any>)[key] ?? null;
}

function text(v: any): string | null {
	if (v == null) return null;
	if (typeof v === 'string') return v || null;
	if (typeof v === 'object' && v.value != null) return String(v.value) || null;
	return null;
}

/** Nombre de jours d'une location, du … au … inclus (21 → 23 = 3 jours) */
export function rentalDays(start?: string | null, end?: string | null): number {
	if (!start) return 0;
	const s = new Date(String(start).slice(0, 10) + 'T12:00:00Z').getTime();
	const e = new Date(String(end || start).slice(0, 10) + 'T12:00:00Z').getTime();
	return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

export function euro(n: number): string {
	return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n || 0);
}

/** Infos de location d'une commande (null si ce n'est pas une location) */
export function getRentalInfo(customizationData: unknown): RentalInfo | null {
	const dur = entry(customizationData, RENTAL_KEYS.duration);
	const ret = entry(customizationData, RENTAL_KEYS.returnTime);
	const cau = entry(customizationData, RENTAL_KEYS.caution);
	if (!dur && !ret && !cau) return null;
	return {
		days: dur && typeof dur === 'object' && dur.days ? Number(dur.days) : null,
		unitPrice: dur && typeof dur === 'object' && dur.unit_price != null ? Number(dur.unit_price) : null,
		durationLabel: text(dur),
		returnTime: text(ret),
		caution: cau && typeof cau === 'object' && cau.amount ? Number(cau.amount) : 0
	};
}

/** « lundi 21 décembre 2026 » (+ « à 10:00 ») */
export function formatRentalMoment(date?: string | null, time?: string | null): string {
	if (!date) return '';
	const d = new Date(String(date).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('fr-FR', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	return time ? `${d} à ${String(time).slice(0, 5)}` : d;
}
