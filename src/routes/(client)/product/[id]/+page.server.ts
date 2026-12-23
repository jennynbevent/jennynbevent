import { readDeliverySettings } from '$lib/delivery/settings';
import { shopIsPausedNow } from '$lib/shop/pause-server';
import { PAUSED_ERROR } from '$lib/shop/pause';
import { error } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { superValidate, fail, message, setError } from 'sveltekit-superforms';
import { zod } from 'sveltekit-superforms/adapters';
import { createLocalDynamicSchema, createCartSchema } from './schema';
import { buildSelectedOptions, totalWithOptions, optionLines, REMISE_EMAIL } from '$lib/cart/options';
import { ErrorLogger } from '$lib/services/error-logging';
import { RENTAL_KEYS, RENTAL_MODE_LABEL, RENTAL_QTY_KEY, RENTAL_ACTIVE_STATUSES, rentalDays, RENTAL_TOLERANCE_DEFAULT, rentalUsage, rentalBlockedDays, rentalConflict, euro } from '$lib/utils/rental';
import { checkStock, lineQuantity } from '$lib/stock/server';

export const load: PageServerLoad = async ({ params, locals, url, parent }) => {
	try {
		const { id } = params;
		const { shopId } = await parent();
		if (!shopId) throw error(404, 'Boutique non trouvée');

		const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
		if (!uuidRegex.test(id)) {
			throw error(404, 'Produit non trouvé');
		}

		const { data: shopRow } = await (locals.supabaseServiceRole as any)
			.from('shops')
			.select('slug')
			.eq('id', shopId)
			.single();
		if (!shopRow?.slug) throw error(404, 'Boutique non trouvée');

		const { data: productData, error: dbError } = await (locals.supabaseServiceRole as any).rpc(
			'get_order_data',
			{ p_slug: shopRow.slug, p_product_id: id }
		);

		if (dbError || !productData) {
			throw error(productData ? 500 : 404, productData ? 'Erreur serveur' : 'Boutique non trouvée');
		}

		const { shop, product, customForm, customFields, availabilities, unavailabilities, datesWithLimitReached } =
			productData;

		let productImages: Array<{ image_url: string; display_order: number }> = [];
		if (product?.id) {
			const { data: images, error: imagesError } = await locals.supabase
				.from('product_images')
				.select('image_url, display_order')
				.eq('product_id', product.id)
				.order('display_order', { ascending: true });
			if (!imagesError && images) productImages = images;
			else if (product.image_url) productImages = [{ image_url: product.image_url, display_order: 0 }];
		}

		if (!shop || !product) throw error(404, !shop ? 'Boutique non trouvée' : 'Produit non trouvé');
		if (!shop.is_visible && !url.searchParams.get('preview')) throw error(404, 'Boutique non trouvée');

		// Locations : exemplaires occupés par jour (plusieurs exemplaires + jours de battement)
		let reservedRanges: Array<{ start_date: string; end_date: string }> = [];
		let rentalUnits = 1;
		let rentalBuffer = 0;
		let rentalUsageMap: Record<string, number> = {};
		if (product.booking_type === 'reservation') {
			const { data: ru, error: ruError } = await (locals.supabaseServiceRole as any)
				.from('products')
				.select('rental_units, rental_buffer_days')
				.eq('id', product.id)
				.single();
			if (!ruError && ru) {
				rentalUnits = Math.max(1, Number(ru.rental_units) || 1);
				rentalBuffer = Math.max(0, Number(ru.rental_buffer_days) || 0);
			}
			const { data: reservedOrders } = await (locals.supabaseServiceRole as any)
				.from('orders')
				.select('pickup_date, pickup_date_end, customization_data')
				.eq('product_id', product.id)
				.not('pickup_date_end', 'is', null)
				.gte('pickup_date_end', new Date(Date.now() - 40 * 86400000).toISOString().slice(0, 10))
				.in('status', RENTAL_ACTIVE_STATUSES);
			const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
			rentalUsageMap = rentalUsage(reservedOrders || [], rentalBuffer, today);
			reservedRanges = rentalBlockedDays(rentalUsageMap, rentalUnits, 1).map((d) => ({ start_date: d, end_date: d }));
		}

		// Option « mode de remise + QR code » (colonne ajoutée séparément : ignorée si absente)
		let showDeliveryOptions = false;
		let showPhotoUpload = false;
		{
			const { data: opt, error: optError } = await (locals.supabaseServiceRole as any)
				.from('products')
				.select('show_delivery_options')
				.eq('id', product.id)
				.single();
			if (!optError && opt) showDeliveryOptions = !!opt.show_delivery_options;
			// Option « Votre photo » (colonne ajoutée séparément : ignorée si absente)
			const { data: ph, error: phError } = await (locals.supabaseServiceRole as any)
				.from('products')
				.select('show_photo_upload')
				.eq('id', product.id)
				.single();
			if (!phError && ph) showPhotoUpload = !!ph.show_photo_upload;
		}
		// Location : durée maximale et caution (colonnes ajoutées séparément : ignorées si absentes)
		let maxReservationDays = 0;
		let cautionAmount = 0;
		{
			const { data: rent, error: rentError } = await (locals.supabaseServiceRole as any)
				.from('products')
				.select('max_reservation_days, caution_amount')
				.eq('id', product.id)
				.single();
			if (!rentError && rent) {
				maxReservationDays = Number(rent.max_reservation_days) || 0;
				cautionAmount = Number(rent.caution_amount) || 0;
			}
		}
		let rentalTolerance = RENTAL_TOLERANCE_DEFAULT;
		{
			const { data: tl, error: tlError } = await (locals.supabaseServiceRole as any).from('products').select('rental_tolerance_hours').eq('id', product.id).single();
			if (!tlError && tl && tl.rental_tolerance_hours != null) rentalTolerance = Number(tl.rental_tolerance_hours);
		}
		// Disponibilité (Bientôt de retour / Indisponible) et délai d'envoi
		let availability = 'available';
		let shipDays: number | null = null;
		let parcelSize: string | null = null;
		{
			const { data: av, error: avError } = await (locals.supabaseServiceRole as any)
				.from('products')
				.select('availability, ship_days, parcel_size')
				.eq('id', product.id)
				.single();
			if (!avError && av) {
				availability = av.availability || 'available';
				shipDays = typeof av.ship_days === 'number' ? av.ship_days : null;
				parcelSize = av.parcel_size || null;
			}
		}
		// Stock (colonnes ajoutées séparément : ignorées si absentes)
		let stockLow: number | null = null;
		{
			const { data: st, error: stError } = await (locals.supabaseServiceRole as any)
				.from('products')
				.select('track_stock, stock_quantity, stock_alert')
				.eq('id', product.id)
				.single();
			if (!stError && st?.track_stock && product.booking_type !== 'reservation') {
				const q = Number(st.stock_quantity) || 0;
				if (q <= 0 && availability === 'available') availability = 'out';
				else if (q > 0 && q <= (st.stock_alert ?? 3)) stockLow = q;
			}
		}

		// Livraison activée dans la boutique ? (étiquette « Retrait ou livraison »)
		let deliveryOn = false;
		try {
			const { data: sd } = await (locals.supabaseServiceRole as any).from('shops').select('delivery_settings').eq('id', shopId).single();
			deliveryOn = readDeliverySettings(sd?.delivery_settings).enabled;
		} catch {
			deliveryOn = false;
		}

		const dynamicSchema = createLocalDynamicSchema(customFields || []);
		return {
			shop,
			product: { ...product, images: productImages, show_delivery_options: showDeliveryOptions, show_photo_upload: showPhotoUpload, availability, stock_low: stockLow, ship_days: shipDays, parcel_size: parcelSize, delivery_on: deliveryOn, max_reservation_days: maxReservationDays, caution_amount: cautionAmount, rental_tolerance_hours: rentalTolerance },
			productImages,
			customForm,
			customFields: customFields || [],
			availabilities: availabilities || [],
			unavailabilities: unavailabilities || [],
			datesWithLimitReached: datesWithLimitReached || [],
			reservedRanges,
			rentalUnits,
			rentalUsage: rentalUsageMap,
			orderLimitStats: null,
			form: await superValidate(zod(dynamicSchema)),
			cartForm: await superValidate(zod(createCartSchema(customFields || [])), { id: 'cart' })
		};
	} catch (err) {
		if (err && typeof err === 'object' && 'status' in err) throw err;
		throw error(500, 'Erreur inattendue lors du chargement du produit');
	}
};

export const actions: Actions = {
	// Panier : enregistre l'article tel que le client l'a personnalisé (prix calculé ici)
	addToCart: async ({ request, params, locals }) => {
		const formData = await request.formData();
		const shopId = formData.get('shopId') as string;
		const productId = params.id;
		const uuid = /^[0-9a-f-]{36}$/i;
		if (!shopId || !uuid.test(shopId) || !uuid.test(productId)) {
			const form = await superValidate(formData, zod(createCartSchema([])), { id: 'cart' });
			return fail(400, { form, error: 'Données manquantes' });
		}

		const { data: product } = await (locals.supabaseServiceRole as any)
			.from('products')
			.select('*')
			.eq('id', productId)
			.eq('shop_id', shopId)
			.eq('is_active', true)
			.maybeSingle();
		if (!product || product.booking_type === 'reservation') {
			const form = await superValidate(formData, zod(createCartSchema([])), { id: 'cart' });
			return fail(400, { form, error: 'Cet article ne peut pas être ajouté au panier.' });
		}

		let customFields: any[] = [];
		if (product.form_id) {
			const { data: formFields } = await (locals.supabaseServiceRole as any)
				.from('form_fields')
				.select('*')
				.eq('form_id', product.form_id)
				.order('order');
			customFields = formFields || [];
		}

		const form = await superValidate(formData, zod(createCartSchema(customFields)), { id: 'cart' });
		if (!form.valid) return fail(400, { form });
		if (await shopIsPausedNow(locals.supabaseServiceRole as any)) return fail(400, { form, error: PAUSED_ERROR });

		if (product.availability && product.availability !== 'available') {
			return fail(400, { form, error: 'Cet article n’est pas disponible à la commande pour le moment.' });
		}
		const showDeliveryOptions = !!product.show_delivery_options; // = afficher « Votre QR code »
		// Article « Fichier par e-mail » : rien à expédier
		const mode: 'print' | 'email' = product.parcel_size === 'email' ? 'email' : 'print';
		const qrCodeUrl = showDeliveryOptions ? form.data.qr_code_url || '' : '';
		const photoUrl = product.show_photo_upload ? form.data.photo_url || '' : '';

		const selectedOptions = buildSelectedOptions(customFields, form.data.customization_data);
		if (qrCodeUrl) selectedOptions['QR code du client'] = { value: 'Joint ✓ (voir les images)', type: 'short-text', price: 0, fieldId: 'qr_code', fieldType: 'short-text' };
		if (photoUrl) selectedOptions['Photo du client'] = { value: 'Jointe ✓ (voir les images)', type: 'short-text', price: 0, fieldId: 'photo', fieldType: 'short-text' };
		const total = totalWithOptions(product.base_price || 0, selectedOptions);
		if (mode === 'email') {
			selectedOptions['Mode de remise'] = { value: REMISE_EMAIL, type: 'short-text', price: 0, fieldId: 'delivery_mode', fieldType: 'short-text' };
		}

		// Stock (articles « Suivre le stock »)
		if (mode !== 'email') {
			const stockError = await checkStock(locals.supabaseServiceRole as any, [
				{ product_id: product.id, quantity: lineQuantity(selectedOptions) }
			]);
			if (stockError) return fail(400, { form, error: stockError });
		}

		const { data: ref, error: refError } = await (locals.supabaseServiceRole as any).rpc('generate_order_ref');
		if (refError || !ref) return fail(500, { form, error: 'Erreur, merci de réessayer.' });

		const lineData = {
			kind: 'cart_item',
			shop_id: shopId,
			product_id: product.id,
			product_name: product.name,
			product_base_price: product.base_price || 0,
			image_url: product.image_url || null,
			customization_data: selectedOptions,
			total_amount: total,
			delivery_mode: mode,
			min_days_notice: product.min_days_notice || 0,
			inspiration_photos: [qrCodeUrl, photoUrl].filter(Boolean),
		};
		const { error: insertError } = await (locals.supabaseServiceRole as any)
			.from('pending_orders')
			.insert({ order_ref: ref, order_data: lineData });
		if (insertError) return fail(500, { form, error: 'Erreur, merci de réessayer.' });

		const lines = optionLines(selectedOptions);
		return message(form, {
			cartItem: {
				ref,
				productId: product.id,
				name: product.name,
				image: product.image_url || null,
				price: total,
				mode,
				lines,
				minDaysNotice: product.min_days_notice || 0,
				addedAt: Date.now(),
			},
		});
	},

	createProductOrder: async ({ request, params, locals }) => {
		const rateLimitExceeded = request.headers.get('x-rate-limit-exceeded');
		if (rateLimitExceeded === 'true') {
			const rateLimitMessage =
				request.headers.get('x-rate-limit-message') || 'Trop de tentatives. Veuillez patienter.';
			const tempSchema = createLocalDynamicSchema([]);
			const form = await superValidate(request, zod(tempSchema));
			setError(form, '', rateLimitMessage);
			return { form };
		}

		try {
			const { id } = params;
			if (!id) throw error(400, 'Paramètre produit manquant');

			const formData = await request.formData();
			const shopId = formData.get('shopId') as string;
			const productId = (formData.get('productId') as string) || id;
			if (!shopId || !productId) throw error(400, 'Données manquantes');

			const { data: shop, error: shopError } = await (locals.supabaseServiceRole as any)
				.from('shops')
				.select('id, name, profile_id')
				.eq('id', shopId)
				.eq('is_active', true)
				.single();

			if (shopError || !shop) throw error(404, 'Boutique non trouvée');

			const { data: product, error: productError } = await (locals.supabaseServiceRole as any)
				.from('products')
				.select('id, name, description, base_price, form_id, booking_type, min_days_notice, min_reservation_days, deposit_percentage')
				.eq('id', productId)
				.eq('shop_id', shop.id)
				.eq('is_active', true)
				.single();

			if (productError || !product) throw error(404, 'Produit non trouvé');

			const bookingType = product.booking_type || 'pickup';
			if (bookingType === 'reservation') {
				const { data: rent, error: rentError } = await (locals.supabaseServiceRole as any)
					.from('products')
					.select('max_reservation_days, caution_amount')
					.eq('id', product.id)
					.single();
				if (!rentError && rent) Object.assign(product, rent);
				const { data: tl, error: tlError } = await (locals.supabaseServiceRole as any).from('products').select('rental_tolerance_hours').eq('id', product.id).single();
				if (!tlError && tl) Object.assign(product, tl);
				const { data: ru, error: ruError } = await (locals.supabaseServiceRole as any)
					.from('products')
					.select('rental_units, rental_buffer_days')
					.eq('id', product.id)
					.single();
				if (!ruError && ru) Object.assign(product, ru);
			}

			let showDeliveryOptions = false;
			{
				const { data: opt, error: optError } = await (locals.supabaseServiceRole as any)
					.from('products')
					.select('show_delivery_options')
					.eq('id', product.id)
					.single();
				if (!optError && opt) showDeliveryOptions = !!opt.show_delivery_options && bookingType !== 'reservation';
			}

			let customFields: any[] = [];
			if (product.form_id) {
				const { data: formFields } = await (locals.supabaseServiceRole as any)
					.from('form_fields')
					.select('*')
					.eq('form_id', product.form_id)
					.order('order');
				customFields = formFields || [];
			}

			const dynamicSchema = createLocalDynamicSchema(customFields);
			const form = await superValidate(formData, zod(dynamicSchema));
			if (!form.valid) return fail(400, { form });
			if (await shopIsPausedNow(locals.supabaseServiceRole as any)) {
				setError(form, '', PAUSED_ERROR);
				return fail(400, { form, error: PAUSED_ERROR });
			}

			const {
				customer_name,
				customer_email,
				customer_phone,
				customer_instagram,
				pickup_date,
				pickup_time,
				pickup_date_end,
				return_time,
				rental_qty,
				additional_information,
				customization_data,
				delivery_mode,
				qr_code_url
			} = form.data;
			const isEmailDelivery = showDeliveryOptions && delivery_mode === 'email';
			const qrCodeUrl = showDeliveryOptions ? qr_code_url : '';

			if (bookingType === 'reservation') {
				if (!pickup_date_end) {
					return fail(400, { form, error: 'Veuillez sélectionner une date de fin pour la plage de réservation.' });
				}
				const startStr = `${new Date(pickup_date).getFullYear()}-${String(new Date(pickup_date).getMonth() + 1).padStart(2, '0')}-${String(new Date(pickup_date).getDate()).padStart(2, '0')}`;
				const endStr = `${new Date(pickup_date_end).getFullYear()}-${String(new Date(pickup_date_end).getMonth() + 1).padStart(2, '0')}-${String(new Date(pickup_date_end).getDate()).padStart(2, '0')}`;
				if (endStr < startStr) {
					return fail(400, { form, error: 'La date de fin doit être après la date de début.' });
				}
				const minStart = new Date();
				minStart.setDate(minStart.getDate() + (product.min_days_notice || 0));
				minStart.setHours(0, 0, 0, 0);
				if (new Date(pickup_date + 'T12:00:00Z') < minStart) {
					return fail(400, { form, error: `La réservation doit commencer au moins ${product.min_days_notice || 0} jour(s) à l'avance.` });
				}
				if (!customer_phone || !String(customer_phone).trim()) {
					setError(form, '', 'Le numéro de téléphone est obligatoire pour une location.');
					return fail(400, { form });
				}
				if (!pickup_time) {
					setError(form, '', 'Veuillez choisir une heure de récupération.');
					return fail(400, { form });
				}
				if (!return_time) {
					setError(form, '', 'Veuillez choisir une heure de restitution.');
					return fail(400, { form });
				}
				const maxDays = (product as any).max_reservation_days ?? 0;
				const tol = (product as any).rental_tolerance_hours ?? RENTAL_TOLERANCE_DEFAULT;
				if (maxDays > 0 && rentalDays(pickup_date, pickup_date_end, pickup_time, return_time, tol) > maxDays) {
					setError(form, '', `La location est limitée à ${maxDays} jour(s) maximum.`);
					return fail(400, { form });
				}
				// Exemplaires disponibles sur toute la période (avec jours de battement)
				{
					const totalUnits = Math.max(1, Number((product as any).rental_units) || 1);
					const qty = Math.floor(Number(rental_qty) || 1);
					if (qty < 1 || qty > totalUnits) {
						setError(form, '', `Vous pouvez louer au maximum ${totalUnits} exemplaire(s).`);
						return fail(400, { form });
					}
					const { data: activeOrders } = await (locals.supabaseServiceRole as any)
						.from('orders')
						.select('pickup_date, pickup_date_end, customization_data')
						.eq('product_id', product.id)
						.not('pickup_date_end', 'is', null)
						.in('status', RENTAL_ACTIVE_STATUSES);
					const usage = rentalUsage(activeOrders || [], Number((product as any).rental_buffer_days) || 0);
					const conflict = rentalConflict(usage, totalUnits, qty, startStr, endStr);
					if (conflict) {
						const left = Math.max(0, totalUnits - (usage[conflict] || 0));
						const day = new Date(conflict + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
						setError(form, '', left > 0 ? `Il ne reste que ${left} exemplaire(s) disponible(s) le ${day}.` : `Cet article n'est plus disponible le ${day}. Choisissez d'autres dates.`);
						return fail(400, { form });
					}
				}
				const minDays = 0; // la durée minimale est remplacée par la durée maximale
				if (minDays > 0 && pickup_date && pickup_date_end) {
					const durationDays = 1 + Math.round((new Date(pickup_date_end).getTime() - new Date(pickup_date).getTime()) / (24 * 60 * 60 * 1000));
					if (durationDays < minDays) {
						return fail(400, {
							form,
							error: `La réservation doit couvrir au moins ${minDays} jour(s). Vous avez choisi ${durationDays} jour(s).`
						});
					}
				}
			} else if (!isEmailDelivery) {
				if (!pickup_time) {
					return fail(400, { form, error: 'Veuillez sélectionner un créneau horaire de récupération.' });
				}
			}

			let selectedDate: string;
			let selectedDateObj: Date;
			try {
				// Envoi par e-mail : pas de date à choisir, fichier envoyé sous 48 h
				selectedDateObj = isEmailDelivery ? new Date(Date.now() + 2 * 24 * 60 * 60 * 1000) : new Date(pickup_date);
				selectedDate = `${selectedDateObj.getFullYear()}-${String(selectedDateObj.getMonth() + 1).padStart(2, '0')}-${String(selectedDateObj.getDate()).padStart(2, '0')}`;
			} catch {
				return fail(400, { form, error: 'Date de retrait invalide' });
			}

			const pickupDay = selectedDateObj.getDay();
			const { data: availability } = await (locals.supabaseServiceRole as any)
				.from('availabilities')
				.select('daily_order_limit')
				.eq('shop_id', shop.id)
				.eq('day', pickupDay)
				.single();

			if (bookingType === 'pickup' && !isEmailDelivery && availability?.daily_order_limit) {
				const { data: existingOrders } = await (locals.supabaseServiceRole as any)
					.from('orders')
					.select('id')
					.eq('shop_id', shop.id)
					.eq('pickup_date', selectedDate)
					.in('status', ['pending', 'quoted', 'confirmed', 'to_verify']);
				if (existingOrders && existingOrders.length >= availability.daily_order_limit) {
					return fail(400, {
						form,
						error: `Limite quotidienne atteinte (${availability.daily_order_limit} commandes maximum ce jour)`
					});
				}
			}

			const selectedOptions: Record<string, any> = {};
			Object.entries(customization_data || {}).forEach(([fieldId, value]) => {
				const field = customFields.find((f: any) => f.id === fieldId);
				if (!field) return;
				const key = field.label;
				if (['short-text', 'long-text', 'number'].includes(field.type)) {
					selectedOptions[key] = { value, type: field.type, price: 0, fieldId, fieldType: field.type };
				} else if (field.type === 'single-select' && Array.isArray(field.options)) {
					const option = field.options.find((opt: any) => opt.label === value);
					if (option)
						selectedOptions[key] = {
							value: option.label,
							type: field.type,
							price: option.price || 0,
							fieldId,
							fieldType: field.type
						};
				} else if (
					field.type === 'multi-select' &&
					Array.isArray(value) &&
					Array.isArray(field.options)
				) {
					selectedOptions[key] = {
						values: value
							.map((optionLabel: string) => {
								const option = field.options.find((opt: any) => opt.label === optionLabel);
								return option ? { label: option.label, price: option.price || 0 } : null;
							})
							.filter(Boolean),
						type: field.type,
						price: value.reduce((sum: number, optionLabel: string) => {
							const option = field.options.find((opt: any) => opt.label === optionLabel);
							return sum + (option?.price || 0);
						}, 0),
						fieldId,
						fieldType: field.type
					};
				}
			});

			// Mode de remise, visible dans le tableau de bord et les e-mails
			if (showDeliveryOptions) {
				selectedOptions['Mode de remise'] = {
					value: isEmailDelivery ? 'Par e-mail (fichier à imprimer, sous 48 h)' : 'Retrait à Andrésy (78)',
					type: 'short-text',
					price: 0,
					fieldId: 'delivery_mode',
					fieldType: 'short-text'
				};
			}

			// Location : prix par jour × nombre de jours + infos (restitution, caution, solde en espèces)
			const isRental = bookingType === 'reservation';
			const days = isRental ? rentalDays(pickup_date, pickup_date_end, pickup_time, return_time, (product as any).rental_tolerance_hours ?? RENTAL_TOLERANCE_DEFAULT) : 1;
			const rentQty = isRental ? Math.max(1, Math.floor(Number(rental_qty) || 1)) : 1;
			let totalPrice = (product.base_price || 0) * days * rentQty;
			Object.values(selectedOptions).forEach((val: any) => {
				if (val?.price !== undefined) totalPrice += val.price || 0;
			});
			if (isRental) {
				const base = { type: 'short-text', price: 0, fieldType: 'short-text' };
				selectedOptions['Mode de remise'] = { ...base, value: RENTAL_MODE_LABEL, fieldId: 'delivery_mode' };
				selectedOptions[RENTAL_KEYS.duration] = {
					...base,
					value: `${rentQty > 1 ? rentQty + ' × ' : ''}${days} jour${days > 1 ? 's' : ''} × ${euro(product.base_price || 0)}`,
					fieldId: 'rental_duration',
					days,
					unit_price: product.base_price || 0
				};
				if (rentQty > 1) {
					selectedOptions[RENTAL_QTY_KEY] = { ...base, value: String(rentQty), fieldId: 'rental_qty', units: rentQty };
				}
				selectedOptions[RENTAL_KEYS.returnTime] = { ...base, value: String(return_time).slice(0, 5), fieldId: 'rental_return_time' };
				const caution = Number((product as any).caution_amount) || 0;
				if (caution > 0) {
					selectedOptions[RENTAL_KEYS.caution] = {
						...base,
						value: `${euro(caution)} en chèque ou en espèces, à remettre au retrait`,
						fieldId: 'rental_caution',
						amount: caution
					};
				}
				const pct = Number((product as any).deposit_percentage ?? 100);
				if (pct > 0 && pct < 100) {
					const due = Math.round(totalPrice * pct) / 100;
					selectedOptions[RENTAL_KEYS.balance] = {
						...base,
						value: `${euro(totalPrice - due)} en espèces`,
						fieldId: 'rental_balance'
					};
				}
			}

			// Stock (articles « Suivre le stock ») : pas pour les locations ni les fichiers par e-mail
			if (!isRental && !isEmailDelivery) {
				const stockError = await checkStock(locals.supabaseServiceRole as any, [
					{ product_id: product.id, quantity: lineQuantity(selectedOptions) }
				]);
				if (stockError) {
					setError(form, '', stockError);
					return fail(400, { form, error: stockError });
				}
			}

			const { data: orderRefData, error: orderRefError } = await (locals.supabaseServiceRole as any).rpc(
				'generate_order_ref'
			);
			if (orderRefError || !orderRefData) {
				await ErrorLogger.logCritical(
					orderRefError || new Error('Failed to generate order_ref'),
					{ shopId: shop.id, productId: id },
					{ action: 'createPendingOrder', step: 'generate_order_ref' }
				);
				return fail(500, { form, error: 'Erreur lors de la génération de la référence' });
			}
			const order_ref = orderRefData;

			const orderData: Record<string, any> = {
				shop_id: shop.id,
				product_id: id,
				customer_name,
				customer_email,
				customer_phone,
				customer_instagram,
				pickup_date: selectedDate,
				pickup_time: isEmailDelivery ? null : pickup_time || null,
				additional_information,
				customization_data: selectedOptions,
				total_amount: totalPrice,
				product_name: product.name,
				order_ref,
				inspiration_photos: qrCodeUrl ? [qrCodeUrl] : []
			};
			if (bookingType === 'reservation' && pickup_date_end) {
				const endStr = `${new Date(pickup_date_end).getFullYear()}-${String(new Date(pickup_date_end).getMonth() + 1).padStart(2, '0')}-${String(new Date(pickup_date_end).getDate()).padStart(2, '0')}`;
				orderData.pickup_date_end = endStr;
			}

			const { error: pendingOrderError } = await (locals.supabaseServiceRole as any)
				.from('pending_orders')
				.insert({ order_data: orderData, order_ref });

			if (pendingOrderError) {
				return fail(500, { form, error: 'Erreur lors de la création de la commande' });
			}

			return message(form, {
				success: true,
				redirectTo: `/product/${id}/checkout/${order_ref}`
			});
		} catch (err) {
			const tempSchema = createLocalDynamicSchema([]);
			const form = await superValidate(request, zod(tempSchema));
			setError(form, '', 'Erreur serveur inattendue. Veuillez réessayer.');
			return { form };
		}
	}
};
