import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getUserPermissions } from '$lib/auth';
import { uploadProductImage } from '$lib/cloudinary';

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

/** Photo d'un choix de personnalisation (ex : la carte « Nude » à côté du choix « Nude ») — réservé à la boutique */
export const POST: RequestHandler = async ({ request, locals }) => {
	const { user } = await locals.safeGetSession();
	if (!user) return json({ error: 'Non autorisé' }, { status: 401 });
	const permissions = await getUserPermissions(user.id, locals.supabase);
	if (!permissions.shopId) return json({ error: 'Boutique introuvable' }, { status: 403 });

	const form = await request.formData();
	const file = form.get('file');
	if (!(file instanceof File) || file.size === 0) return json({ error: 'Aucune image reçue' }, { status: 400 });
	if (file.size > MAX_BYTES) return json({ error: 'Image trop lourde (10 Mo maximum)' }, { status: 400 });
	if (file.type && !TYPES.includes(file.type)) return json({ error: 'Format non accepté (JPG, PNG, WEBP ou HEIC)' }, { status: 400 });

	try {
		const { secure_url } = await uploadProductImage(file, permissions.shopId, undefined, Math.floor(Math.random() * 1e6));
		return json({ url: secure_url });
	} catch (e) {
		console.error('[upload-option-image]', e);
		return json({ error: "L'envoi de la photo a échoué" }, { status: 500 });
	}
};
