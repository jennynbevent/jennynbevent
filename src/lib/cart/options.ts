/** Calcul des options choisies et du prix d'un article (côté serveur, prix de confiance) */

export type CustomField = {
	id: string;
	label: string;
	type: 'short-text' | 'long-text' | 'number' | 'single-select' | 'multi-select' | 'quantity-tiers';
	required?: boolean;
	options?: Array<{ label: string; price?: number }>;
};

export function buildSelectedOptions(customFields: CustomField[], customizationData: Record<string, any> | undefined) {
	const selectedOptions: Record<string, any> = {};
	Object.entries(customizationData || {}).forEach(([fieldId, value]) => {
		const field = customFields.find((f) => f.id === fieldId);
		if (!field) return;
		const key = field.label;
		if (['short-text', 'long-text', 'number'].includes(field.type)) {
			if (value === undefined || value === null || String(value).trim() === '') return;
			selectedOptions[key] = { value, type: field.type, price: 0, fieldId, fieldType: field.type };
		} else if (field.type === 'single-select' && Array.isArray(field.options)) {
			const option = field.options.find((opt) => opt.label === value);
			if (option)
				selectedOptions[key] = { value: option.label, type: field.type, price: option.price || 0, fieldId, fieldType: field.type };
		} else if (field.type === 'quantity-tiers' && Array.isArray(field.options)) {
			// Quantité avec prix dégressifs : le prix de l'article = quantité × prix à l'unité
			const option = field.options.find((opt) => opt.label === value);
			const tier = option ? tierOf(option) : null;
			if (tier)
				selectedOptions[key] = {
					value: `${tier.quantity} (à ${formatEuro(tier.unitPrice)} l'unité)`,
					type: 'short-text',
					price: tier.total,
					fieldId,
					fieldType: 'quantity-tiers',
					replacesBase: true,
					quantity: tier.quantity,
					unitPrice: tier.unitPrice,
				};
		} else if (field.type === 'multi-select' && Array.isArray(value) && Array.isArray(field.options)) {
			const values = value
				.map((label: string) => {
					const option = field.options!.find((opt) => opt.label === label);
					return option ? { label: option.label, price: option.price || 0 } : null;
				})
				.filter(Boolean) as Array<{ label: string; price: number }>;
			if (!values.length) return;
			selectedOptions[key] = {
				values,
				type: field.type,
				price: values.reduce((s, v) => s + (v.price || 0), 0),
				fieldId,
				fieldType: field.type,
			};
		}
	});
	return selectedOptions;
}

export function totalWithOptions(basePrice: number, selectedOptions: Record<string, any>) {
	// Si une « Quantité avec prix dégressifs » est choisie, elle remplace le prix de base
	const replaced = Object.values(selectedOptions || {}).some((v: any) => v?.replacesBase);
	let total = replaced ? 0 : Number(basePrice) || 0;
	Object.values(selectedOptions).forEach((v: any) => {
		total += Number(v?.price) || 0;
	});
	return Math.round(total * 100) / 100;
}

/** Résumé lisible des options (pour le panier et les e-mails) */
export function optionLines(selectedOptions: Record<string, any>): string[] {
	return Object.entries(selectedOptions || {})
		.filter(([key]) => key !== 'Mode de remise')
		.map(([key, v]: [string, any]) => {
			if (Array.isArray(v?.values)) return `${key} : ${v.values.map((x: any) => x.label).join(', ')}`;
			return `${key} : ${v?.value ?? ''}`;
		})
		.filter((l) => l.length < 300);
}

export const REMISE_EMAIL = 'Par e-mail (fichier à imprimer, sous 48 h)';
export const REMISE_RETRAIT = 'Retrait à Andrésy (78)';

/** Palier de quantité : { label: "20", price: 3.1 } → 20 × 3,10 € */
export function tierOf(option: { label: string; price?: number }) {
	const quantity = parseInt(String(option.label).replace(/\s/g, ''), 10);
	const unitPrice = Number(option.price) || 0;
	if (!Number.isFinite(quantity) || quantity <= 0 || unitPrice < 0) return null;
	return { quantity, unitPrice, total: Math.round(quantity * unitPrice * 100) / 100 };
}

/** Remise d'un palier par rapport au prix à l'unité du plus petit palier (en %, arrondi) */
export function tierDiscounts(options: Array<{ label: string; price?: number }>) {
	const tiers = options.map(tierOf);
	const valid = tiers.filter(Boolean) as Array<{ quantity: number; unitPrice: number; total: number }>;
	if (!valid.length) return tiers.map(() => 0);
	const ref = valid.reduce((a, b) => (b.quantity < a.quantity ? b : a)).unitPrice;
	return tiers.map((t) => (t && ref > 0 && t.unitPrice < ref ? Math.round((1 - t.unitPrice / ref) * 100) : 0));
}

export function formatEuro(n: number) {
	return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
}
