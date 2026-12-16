import { error as svelteError, fail } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { verifyShopOwnership } from '$lib/auth';
import { deleteImageIfUnused } from '$lib/storage';
import { superValidate } from 'sveltekit-superforms';
import { zod } from 'sveltekit-superforms/adapters';
import { createCategoryFormSchema, updateCategoryFormSchema, deleteCategoryFormSchema } from './schema';

export const load: PageServerLoad = async ({ locals, parent }) => {
    const { userId, permissions } = await parent();

    // ✅ OPTIMISÉ : Un seul appel DB pour toutes les données produits
    const { data: productsData, error } = await locals.supabase.rpc('get_products_data', {
        p_profile_id: userId
    });

    if (error) {
        console.error('Error fetching products data:', error);
        throw svelteError(500, 'Erreur lors du chargement des données');
    }

    const { shop } = productsData;
    let products = productsData.products;
    let categories = productsData.categories;

    // Disponibilité de chaque article (colonne ajoutée séparément : ignorée si absente)
    if (Array.isArray(products) && products.length) {
        const { data: av, error: avError } = await (locals.supabase as any)
            .from('products')
            .select('id, availability')
            .in('id', products.map((p: { id: string }) => p.id));
        if (!avError && av) {
            const byId = new Map(av.map((r: { id: string; availability: string | null }) => [r.id, r.availability || 'available']));
            products = products.map((p: { id: string }) => ({ ...p, availability: byId.get(p.id) || 'available' }));
        }
    }

    // Stock de chaque article (colonnes ajoutées séparément : ignorées si absentes)
    if (Array.isArray(products) && products.length) {
        const { data: st, error: stError } = await (locals.supabase as any)
            .from('products')
            .select('id, booking_type, track_stock, stock_quantity, stock_alert')
            .in('id', products.map((p: { id: string }) => p.id));
        if (!stError && st) {
            const byId = new Map(st.map((r: any) => [r.id, r]));
            products = products.map((p: any) => {
                const r: any = byId.get(p.id);
                return r ? { ...p, booking_type: r.booking_type, track_stock: !!r.track_stock, stock_quantity: Number(r.stock_quantity) || 0, stock_alert: r.stock_alert ?? 3 } : p;
            });
        }
    }

    // Sous-titres des catégories (colonne ajoutée séparément : ignorée si absente)
    if (Array.isArray(categories) && categories.length) {
        const { data: extra } = await (locals.supabase as any)
            .from('categories')
            .select('id, description')
            .in('id', categories.map((c: { id: string }) => c.id));
        if (extra) {
            const byId = new Map(extra.map((c: { id: string; description: string | null }) => [c.id, c.description]));
            categories = categories.map((c: { id: string }) => ({ ...c, description: byId.get(c.id) ?? '' }));
        }
    }

    // Initialiser les formulaires Superforms
    const createCategoryForm = await superValidate(zod(createCategoryFormSchema));
    const updateCategoryForm = await superValidate(zod(updateCategoryFormSchema));
    const deleteCategoryForm = await superValidate(zod(deleteCategoryFormSchema));

    const currentProductCount = products?.length ?? 0;
    return {
        products,
        categories,
        currentProductCount,
        userPlan: permissions.plan,
        permissions,
        shopId: permissions.shopId, // ✅ AJOUT : shopId pour les formulaires
        shopSlug: shop.slug,
        createCategoryForm,
        updateCategoryForm,
        deleteCategoryForm
    };
};

export const actions: Actions = {
    deleteProduct: async ({ request, locals }) => {
        const { session } = await locals.safeGetSession();
        const userId = session?.user.id;

        if (!userId) {
            return fail(401, { error: 'Non autorisé' });
        }

        const formData = await request.formData();
        const shopId = formData.get('shopId') as string;
        const shopSlug = formData.get('shopSlug') as string;
        const productId = formData.get('productId') as string;

        if (!shopId || !shopSlug) {
            return fail(400, { error: 'Données de boutique manquantes' });
        }

        // ✅ OPTIMISÉ : Vérifier la propriété avec verifyShopOwnership (évite getShopIdAndSlug)
        const isOwner = await verifyShopOwnership(userId, shopId, locals.supabase);
        if (!isOwner) {
            return fail(403, { error: 'Accès non autorisé à cette boutique' });
        }

        if (!productId) {
            return fail(400, {
                error: 'ID du produit manquant'
            });
        }

        try {
            // Vérifier que le produit appartient à l'utilisateur et récupérer ses infos
            const { data: product, error: checkError } = await locals.supabase
                .from('products')
                .select('id, name, form_id, image_url')
                .eq('id', productId)
                .eq('shop_id', shopId)
                .single();

            if (checkError || !product) {
                return fail(404, { error: 'Produit non trouvé' });
            }

            // Supprimer le formulaire associé s'il existe
            if (product.form_id) {
                // Supprimer d'abord les champs du formulaire
                const { error: fieldsDeleteError } = await locals.supabase
                    .from('form_fields')
                    .delete()
                    .eq('form_id', product.form_id);

                if (fieldsDeleteError) {
                    return fail(500, {
                        error: 'Erreur lors de la suppression des champs du formulaire'
                    });
                }

                // Puis supprimer le formulaire
                const { error: formDeleteError } = await locals.supabase
                    .from('forms')
                    .delete()
                    .eq('id', product.form_id);

                if (formDeleteError) {
                    return fail(500, {
                        error: 'Erreur lors de la suppression du formulaire'
                    });
                }
            }

            // Supprimer le produit
            const { error: deleteError } = await locals.supabase
                .from('products')
                .delete()
                .eq('id', productId)
                .eq('shop_id', shopId);

            if (deleteError) {
                return fail(500, {
                    error: 'Erreur lors de la suppression du produit'
                });
            }

            // Supprimer l'image si elle n'est plus utilisée par d'autres produits
            if (product.image_url) {
                await deleteImageIfUnused(locals.supabase, product.image_url);
            }

            return { message: 'Produit et formulaire supprimés avec succès' };
        } catch (err) {
            return fail(500, {
                error: 'Erreur inattendue lors de la suppression'
            });
        }
    },

    duplicateProduct: async ({ request, locals }) => {
        const { session } = await locals.safeGetSession();
        const userId = session?.user.id;

        if (!userId) {
            return fail(401, { error: 'Non autorisé' });
        }

        const formData = await request.formData();
        const shopId = formData.get('shopId') as string;
        const shopSlug = formData.get('shopSlug') as string;
        const productId = formData.get('productId') as string;

        if (!shopId || !shopSlug) {
            return fail(400, { error: 'Données de boutique manquantes' });
        }

        // ✅ OPTIMISÉ : Vérifier la propriété avec verifyShopOwnership (évite getShopIdAndSlug)
        const isOwner = await verifyShopOwnership(userId, shopId, locals.supabase);
        if (!isOwner) {
            return fail(403, { error: 'Accès non autorisé à cette boutique' });
        }

        if (!productId) {
            return fail(400, {
                error: 'ID du produit manquant'
            });
        }

        try {
            // Récupérer le produit original
            const { data: originalProduct, error: fetchError } = await locals.supabase
                .from('products')
                .select('*')
                .eq('id', productId)
                .eq('shop_id', shopId)
                .single();

            if (fetchError || !originalProduct) {
                return fail(404, {
                    error: 'Produit non trouvé'
                });
            }

            // Créer une copie avec un nom modifié
            const duplicateName = `${originalProduct.name} (Copie)`;

            const { data: newProduct, error: insertError } = await locals.supabase
                .from('products')
                .insert({
                    name: duplicateName,
                    description: originalProduct.description,
                    base_price: originalProduct.base_price,
                    category_id: originalProduct.category_id,
                    shop_id: shopId,
                    min_days_notice: originalProduct.min_days_notice,
                    image_url: originalProduct.image_url
                })
                .select()
                .single();

            if (insertError) {
                return fail(500, {
                    error: 'Erreur lors de la duplication du produit'
                });
            }

            // Dupliquer le formulaire si le produit original en a un
            if (originalProduct.form_id) {
                // Récupérer le formulaire original et ses champs
                const { data: originalForm, error: formError } = await locals.supabase
                    .from('forms')
                    .select(`
                        *,
                        form_fields(*)
                    `)
                    .eq('id', originalProduct.form_id)
                    .single();

                if (formError) {
                    return fail(500, {
                        error: 'Erreur lors de la récupération du formulaire original'
                    });
                }

                if (originalForm) {
                    // Créer un nouveau formulaire
                    const { data: newForm, error: newFormError } = await locals.supabase
                        .from('forms')
                        .insert({
                            shop_id: shopId,
                            is_custom_form: false
                        })
                        .select()
                        .single();

                    if (newFormError) {
                        return fail(500, {
                            error: 'Erreur lors de la création du nouveau formulaire'
                        });
                    }

                    // Dupliquer les champs du formulaire
                    if (originalForm.form_fields && originalForm.form_fields.length > 0) {
                        const formFields = originalForm.form_fields.map((field: any) => ({
                            form_id: newForm.id,
                            label: field.label,
                            type: field.type,
                            options: field.options,
                            required: field.required,
                            order: field.order
                        }));

                        const { error: fieldsError } = await locals.supabase
                            .from('form_fields')
                            .insert(formFields);

                        if (fieldsError) {
                            return fail(500, {
                                error: 'Erreur lors de la duplication des champs du formulaire'
                            });
                        }
                    }

                    // Associer le nouveau formulaire au produit dupliqué
                    const { error: updateError } = await locals.supabase
                        .from('products')
                        .update({ form_id: newForm.id })
                        .eq('id', newProduct.id);

                    if (updateError) {
                        return fail(500, {
                            error: 'Erreur lors de l\'association du formulaire au produit dupliqué'
                        });
                    }
                }
            }

            return { message: 'Produit et formulaire dupliqués avec succès' };
        } catch (err) {
            return fail(500, {
                error: 'Erreur inattendue lors de la duplication'
            });
        }
    },

    createCategory: async ({ request, locals }) => {
        const { session } = await locals.safeGetSession();
        const userId = session?.user.id;

        // ✅ Lire formData AVANT superValidate (car superValidate consomme le body)
        const formData = await request.formData();

        // Validation avec Superforms (passer formData au lieu de request)
        const form = await superValidate(formData, zod(createCategoryFormSchema));

        if (!userId) {
            return fail(401, { form, error: 'Non autorisé' });
        }

        const shopId = formData.get('shopId') as string;
        const shopSlug = formData.get('shopSlug') as string;

        if (!shopId || !shopSlug) {
            return fail(400, { form, error: 'Données de boutique manquantes' });
        }

        // ✅ OPTIMISÉ : Vérifier la propriété avec verifyShopOwnership (évite getShopIdAndSlug)
        const isOwner = await verifyShopOwnership(userId, shopId, locals.supabase);
        if (!isOwner) {
            return fail(403, { form, error: 'Accès non autorisé à cette boutique' });
        }

        if (!form.valid) {
            return fail(400, { form });
        }

        const { name: categoryName } = form.data;
        const trimmedName = categoryName.trim();
        const description = (form.data.description ?? '').trim() || null;

        try {
            // Vérifier si la catégorie existe déjà
            const { data: existingCategory, error: checkError } = await locals.supabase
                .from('categories')
                .select('id, name')
                .eq('name', trimmedName)
                .eq('shop_id', shopId)
                .maybeSingle();

            let newCategory;

            if (existingCategory) {
                // La catégorie existe déjà, on la réutilise
                newCategory = existingCategory;
            } else {
                // Créer la nouvelle catégorie
                const { data: insertedCategory, error: insertError } = await locals.supabase
                    .from('categories')
                    .insert({
                        name: trimmedName,
                        shop_id: shopId,
                        ...(description ? { description } : {})
                    })
                    .select('id, name')
                    .single();

                if (insertError) {
                    console.error('❌ [Create Category] Insert error:', insertError);
                    return fail(500, {
                        form,
                        error: `Erreur lors de la création de la catégorie: ${insertError.message || insertError.code}`
                    });
                }

                newCategory = insertedCategory;
            }

            // ✅ Retourner le formulaire existant avec le message de succès
            form.message = 'Catégorie créée avec succès';
            // Réinitialiser le formulaire pour permettre une nouvelle création
            form.data.name = '';
            form.data.description = '';
            return { form };
        } catch (err) {
            console.error('❌ [Create Category] Unexpected error:', err);
            return fail(500, {
                form,
                error: `Erreur inattendue lors de la création de la catégorie: ${err instanceof Error ? err.message : 'Erreur inconnue'}`
            });
        }
    },

    updateCategory: async ({ request, locals }) => {
        const { session } = await locals.safeGetSession();
        const userId = session?.user.id;

        // Récupérer categoryId, shopId et shopSlug AVANT superValidate (car le body ne peut être lu qu'une fois)
        const formData = await request.formData();

        // Validation avec Superforms
        const form = await superValidate(formData, zod(updateCategoryFormSchema));

        if (!userId) {
            return fail(401, { form, error: 'Non autorisé' });
        }

        const categoryId = formData.get('categoryId') as string;
        const shopId = formData.get('shopId') as string;
        const shopSlug = formData.get('shopSlug') as string;

        if (!categoryId) {
            return fail(400, { form, error: 'ID de la catégorie manquant' });
        }

        if (!shopId || !shopSlug) {
            return fail(400, { form, error: 'Données de boutique manquantes' });
        }

        // ✅ OPTIMISÉ : Vérifier la propriété avec verifyShopOwnership (évite getShopIdAndSlug)
        const isOwner = await verifyShopOwnership(userId, shopId, locals.supabase);
        if (!isOwner) {
            return fail(403, { form, error: 'Accès non autorisé à cette boutique' });
        }

        if (!form.valid) {
            return fail(400, { form });
        }

        const { name: categoryName } = form.data;
        const trimmedName = categoryName.trim();
        const description = (form.data.description ?? '').trim() || null;

        try {
            // Vérifier que la catégorie appartient à l'utilisateur
            const { data: existingCategory, error: checkError } = await locals.supabase
                .from('categories')
                .select('id, name')
                .eq('id', categoryId)
                .eq('shop_id', shopId)
                .single();

            if (checkError || !existingCategory) {
                return fail(404, { form, error: 'Catégorie non trouvée' });
            }

            // Vérifier si le nouveau nom existe déjà
            const { data: duplicateCategory, error: duplicateError } = await locals.supabase
                .from('categories')
                .select('id')
                .eq('shop_id', shopId)
                .eq('name', trimmedName)
                .neq('id', categoryId)
                .single();

            if (duplicateError && duplicateError.code !== 'PGRST116') {
                return fail(500, { form, error: 'Erreur lors de la vérification' });
            }

            if (duplicateCategory) {
                return fail(400, { form, error: 'Cette catégorie existe déjà' });
            }

            // Mettre à jour la catégorie
            const { error: updateError } = await locals.supabase
                .from('categories')
                .update({ name: trimmedName, description })
                .eq('id', categoryId)
                .eq('shop_id', shopId);

            if (updateError) {
                return fail(500, { form, error: 'Erreur lors de la modification de la catégorie' });
            }

            // Retourner le formulaire mis à jour pour Superforms
            const updatedForm = await superValidate(zod(updateCategoryFormSchema));
            updatedForm.message = 'Catégorie modifiée avec succès';
            return { form: updatedForm };
        } catch (err) {
            return fail(500, { form });
        }
    },

    deleteCategory: async ({ request, locals }) => {
        const { session } = await locals.safeGetSession();
        const userId = session?.user.id;

        // ✅ Créer le form dès le début pour pouvoir le retourner dans tous les cas
        const form = await superValidate(zod(deleteCategoryFormSchema));

        if (!userId) {
            return fail(401, { form, error: 'Non autorisé' });
        }

        const formData = await request.formData();
        const categoryId = formData.get('categoryId') as string;
        const shopId = formData.get('shopId') as string;
        const shopSlug = formData.get('shopSlug') as string;

        if (!categoryId) {
            return fail(400, { form, error: 'ID de la catégorie manquant' });
        }

        if (!shopId || !shopSlug) {
            return fail(400, { form, error: 'Données de boutique manquantes' });
        }

        // ✅ OPTIMISÉ : Vérifier la propriété avec verifyShopOwnership (évite getShopIdAndSlug)
        const isOwner = await verifyShopOwnership(userId, shopId, locals.supabase);
        if (!isOwner) {
            return fail(403, { form, error: 'Accès non autorisé à cette boutique' });
        }

        try {
            // Vérifier que la catégorie appartient à l'utilisateur
            const { data: category, error: checkError } = await locals.supabase
                .from('categories')
                .select('id, name')
                .eq('id', categoryId)
                .eq('shop_id', shopId)
                .single();

            if (checkError || !category) {
                return fail(404, { form, error: 'Catégorie non trouvée' });
            }

            // Vérifier si la catégorie a des produits
            const { data: products, error: productsError } = await locals.supabase
                .from('products')
                .select('id')
                .eq('category_id', categoryId)
                .eq('shop_id', shopId);

            if (productsError) {
                return fail(500, { form, error: 'Erreur lors de la vérification des produits' });
            }

            if (products && products.length > 0) {
                return fail(400, {
                    form,
                    error: `Impossible de supprimer la catégorie "${category.name}" car elle contient ${products.length} article${products.length > 1 ? 's' : ''}. Veuillez d'abord déplacer ou supprimer ces articles.`
                });
            }

            // Supprimer la catégorie
            const { error: deleteError } = await locals.supabase
                .from('categories')
                .delete()
                .eq('id', categoryId)
                .eq('shop_id', shopId);

            if (deleteError) {
                return fail(500, { form, error: 'Erreur lors de la suppression de la catégorie' });
            }

            // Retourner le formulaire mis à jour pour Superforms
            form.message = 'Catégorie supprimée avec succès';
            return { form };
        } catch (err) {
            return fail(500, { form, error: 'Erreur inattendue lors de la suppression' });
        }
    },

    // Disponibilité en boutique (Disponible / Bientôt de retour / Indisponible)
    setAvailability: async ({ request, locals }) => {
        const { session } = await locals.safeGetSession();
        const userId = session?.user.id;
        if (!userId) return fail(401, { error: 'Non autorisé' });
        const formData = await request.formData();
        const shopId = String(formData.get('shopId') || '');
        const productId = String(formData.get('productId') || '');
        const value = String(formData.get('availability') || '');
        if (!['available', 'soon', 'unavailable'].includes(value)) return fail(400, { error: 'Valeur invalide' });
        if (!shopId || !productId) return fail(400, { error: 'Données manquantes' });
        if (!(await verifyShopOwnership(userId, shopId, locals.supabase))) {
            return fail(403, { error: 'Accès non autorisé à cette boutique' });
        }
        const { data, error: upErr } = await (locals.supabase as any)
            .from('products')
            .update({ availability: value })
            .eq('id', productId)
            .eq('shop_id', shopId)
            .select('id');
        if (upErr || !data?.length) {
            return fail(500, { error: "Impossible d'enregistrer (la mise à jour SQL a-t-elle été faite ?)" });
        }
        return { success: true, availability: value };
    },

    toggleProductActive: async ({ request, locals }) => {
        const { session } = await locals.safeGetSession();
        const userId = session?.user.id;

        if (!userId) {
            return fail(401, { error: 'Non autorisé' });
        }

        const formData = await request.formData();
        const shopId = formData.get('shopId') as string;
        const shopSlug = formData.get('shopSlug') as string;
        const productId = formData.get('productId') as string;
        const isActive = formData.get('isActive') === 'true';

        if (!shopId || !shopSlug) {
            return fail(400, { error: 'Données de boutique manquantes' });
        }

        // ✅ OPTIMISÉ : Vérifier la propriété avec verifyShopOwnership (évite getShopIdAndSlug)
        const isOwner = await verifyShopOwnership(userId, shopId, locals.supabase);
        if (!isOwner) {
            return fail(403, { error: 'Accès non autorisé à cette boutique' });
        }

        if (!productId) {
            return fail(400, { error: 'ID du produit manquant' });
        }

        try {
            // Vérifier que le produit appartient à l'utilisateur
            const { data: product, error: checkError } = await locals.supabase
                .from('products')
                .select('id, name, is_active')
                .eq('id', productId)
                .eq('shop_id', shopId)
                .single();

            if (checkError || !product) {
                return fail(404, { error: 'Produit non trouvé' });
            }

            // Mettre à jour l'état actif du produit
            const { error: updateError } = await locals.supabase
                .from('products')
                .update({ is_active: isActive })
                .eq('id', productId)
                .eq('shop_id', shopId);

            if (updateError) {
                return fail(500, { error: 'Erreur lors de la mise à jour du produit' });
            }

            return {
                message: `Article ${isActive ? 'activé' : 'désactivé'} avec succès`,
                isActive
            };
        } catch (err) {
            return fail(500, { error: 'Erreur inattendue lors de la mise à jour' });
        }
    }
};