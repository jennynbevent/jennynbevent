/**
 * Location (articles « réservables ») : infos enregistrées dans customization_data
 * de la commande, réutilisées dans le tableau de bord, la page de paiement et les e-mails.
 */

export const RENTAL_MODE_LABEL = 'Retrait à Andrésy (78) · Location';
export const RENTAL_KEYS = {
	duration: 'Durée de location',
	returnTime: 'Heure de restitution',
	caution: 'Caution',
	balance: 'Reste à régler au retrait',
	quantity: 'Quantité louée'
} as const;

export interface RentalInfo {
	days: number | null;
	unitPrice: number | null;
	durationLabel: string | null;
	returnTime: string | null;
	caution: number;
	units: number;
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
		caution: cau && typeof cau === 'object' && cau.amount ? Number(cau.amount) : 0,
		units: rentalUnitsOf(customizationData)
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

// ---------------------------------------------------------------------------
// Stock des locations : plusieurs exemplaires + jours de battement
// ---------------------------------------------------------------------------
export const RENTAL_QTY_KEY = 'Quantité louée';
export const RENTAL_ACTIVE_STATUSES = ['pending', 'quoted', 'confirmed', 'to_verify', 'ready', 'completed'];

/** Nombre d'exemplaires loués par une commande (1 par défaut) */
export function rentalUnitsOf(customizationData: unknown): number {
	const e = entry(customizationData, RENTAL_QTY_KEY);
	const n = e && typeof e === 'object' ? Number(e.units) : 0;
	return n > 0 ? Math.floor(n) : 1;
}

function addDaysIso(iso: string, n: number): string {
	const d = new Date(iso.slice(0, 10) + 'T12:00:00Z');
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

/**
 * Exemplaires occupés par jour (AAAA-MM-JJ → nombre).
 * Chaque location occupe ses jours + les jours de battement avant et après.
 */
export function rentalUsage(
	orders: Array<{ pickup_date: string; pickup_date_end: string | null; customization_data?: unknown }>,
	bufferDays: number,
	fromIso?: string
): Record<string, number> {
	const usage: Record<string, number> = {};
	const b = Math.max(0, Math.floor(bufferDays || 0));
	for (const o of orders) {
		if (!o.pickup_date) continue;
		const start = String(o.pickup_date).slice(0, 10);
		const end = String(o.pickup_date_end || o.pickup_date).slice(0, 10);
		const units = rentalUnitsOf(o.customization_data);
		let d = addDaysIso(start, -b);
		const last = addDaysIso(end, b);
		let guard = 0;
		while (d <= last && guard++ < 400) {
			if (!fromIso || d >= fromIso) usage[d] = (usage[d] || 0) + units;
			d = addDaysIso(d, 1);
		}
	}
	return usage;
}

/** Jours où il ne reste pas assez d'exemplaires pour `qty` */
export function rentalBlockedDays(usage: Record<string, number>, totalUnits: number, qty: number): string[] {
	const total = Math.max(1, Math.floor(totalUnits || 1));
	return Object.entries(usage)
		.filter(([, used]) => used + Math.max(1, qty) > total)
		.map(([d]) => d)
		.sort();
}

/** Premier jour de la période [start, end] sans assez d'exemplaires (ou null) */
export function rentalConflict(usage: Record<string, number>, totalUnits: number, qty: number, start: string, end: string): string | null {
	let d = start.slice(0, 10);
	const last = (end || start).slice(0, 10);
	let guard = 0;
	while (d <= last && guard++ < 400) {
		if ((usage[d] || 0) + Math.max(1, qty) > Math.max(1, totalUnits || 1)) return d;
		d = addDaysIso(d, 1);
	}
	return null;
}
