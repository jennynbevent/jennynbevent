import { freeQtyConfig, freeQtyValid } from '$lib/cart/options';
import { z } from 'zod';
import { uuidSchema, priceSchema } from './common';

/**
 * Schémas de validation pour les formulaires de personnalisation
 * 
 * Il y a 2 types de formulaires :
 * 1. Formulaires de personnalisation de produits (is_custom_form = false)
 *    - Pas de title/description
 * 2. Formulaires personnalisés de boutique (is_custom_form = true)
 *    - Avec title/description optionnels
 * 
 * Structure : forms (table) ← form_fields (table)
 */

// ===== 1. TYPES DE CHAMPS DISPONIBLES =====

export const fieldTypeSchema = z.enum([
    'short-text',    // Ex: "Nom de l'article"
    'long-text',     // Ex: "Description des goûts"
    'number',        // Ex: "Nombre de personnes"
    'single-select', // Ex: "Couleur" avec options Rouge/Blanc/Noir
    'multi-select',  // Ex: "Décorations" avec options multiples
    'quantity-tiers' // Quantité avec prix dégressifs : options = { label: quantité, price: prix à l'unité }
]);

// ===== 2. OPTIONS AVEC PRIX =====

export const formOptionSchema = z.object({
    label: z.string().min(1, 'Le libellé est requis').max(50, 'Max 50 caractères'),
    price: priceSchema,
    image_url: z.string().url().max(500).optional(),   // Photo du choix (facultative)
    description: z.string().max(80, 'Max 80 caractères').optional(), // Petite phrase sous le choix (facultative)
    disabled: z.boolean().optional() // Visible mais indisponible
});

// ===== 3. CHAMP DE FORMULAIRE (table form_fields) =====

export const formFieldSchema = z.object({
    id: uuidSchema,
    form_id: uuidSchema,              // Lien vers le formulaire parent
    label: z.string()
        .min(1, 'Le libellé est requis')
        .max(100, 'Max 100 caractères'),
    type: fieldTypeSchema,
    options: z.array(formOptionSchema).optional(),
    required: z.boolean().default(false),  // False par défaut
    order: z.number().int().min(0)
});

// ===== 3.1. CHAMP DE PERSONNALISATION (pour les formulaires) =====

export const customizationFieldSchema = z.object({
    id: z.string().optional(),           // Optionnel pour les nouveaux champs
    label: z.string().min(1, 'Le libellé est requis').max(100, 'Max 100 caractères'),
    type: fieldTypeSchema,
    required: z.boolean().default(false),
    options: z.array(z.object({
        label: z.string().min(1, 'Le libellé est requis').max(50, 'Max 50 caractères'),
        price: z.number().min(0, 'Le prix doit être positif').optional(),
        image_url: z.string().url().max(500).optional(),
        description: z.string().max(80, 'Max 80 caractères').optional(),
        disabled: z.boolean().optional()
    })).optional().default([])
});

// ===== 4. FORMULAIRE (table forms) =====

// Formulaire de PRODUIT (sans title/description)
export const productFormSchema = z.object({
    id: uuidSchema,
    shop_id: uuidSchema,
    is_custom_form: z.literal(false)  // Toujours false pour les produits
});

// Formulaire PERSONNALISÉ (avec title/description)
export const customFormSchema = z.object({
    id: uuidSchema,
    shop_id: uuidSchema,
    is_custom_form: z.literal(true),  // Toujours true pour les formulaires personnalisés
    title: z.string().max(200).optional(),
    description: z.string().max(500).optional()
});

// Union des deux types de formulaires
export const formSchema = z.discriminatedUnion('is_custom_form', [
    productFormSchema,
    customFormSchema
]);

// ===== 5. RÉPONSES DES CLIENTS =====

// Fonction pour créer un schéma de validation dynamique basé sur les champs configurés
export function createDynamicCustomizationSchema(fields: Array<{
    id: string;
    label: string;
    type: 'short-text' | 'long-text' | 'number' | 'single-select' | 'multi-select' | 'quantity-tiers';
    required: boolean;
    options?: Array<{ label: string; price?: number; image_url?: string; description?: string; disabled?: boolean }>;
}>) {
    const shape: Record<string, any> = {};

    for (const field of fields) {
        let validator: any;

        switch (field.type) {
            case 'short-text':
                validator = z.string();
                if (field.required) {
                    validator = validator.min(2, `${field.label} est requis`);
                }
                break;

            case 'long-text':
                validator = z.string();
                if (field.required) {
                    validator = validator.min(1, `${field.label} est requis`);
                }
                break;

            case 'number':
                validator = z.preprocess(
                    (val) => {
                        // Convertir string → number avant validation
                        if (typeof val === 'string') {
                            const num = parseInt(val);
                            return isNaN(num) ? val : num; // Retourner val si pas un nombre pour que Zod gère l'erreur
                        }
                        return val;
                    },
                    z.number({
                        required_error: field.required ? 'Un nombre est requis' : undefined,
                        invalid_type_error: 'Un nombre est requis'
                    }).int().min(0, 'Le nombre minimum doit être positif').max(365, 'Le nombre maximum est de 365')
                );
                if (!field.required) {
                    validator = validator.optional();
                }
                break;

            case 'quantity-tiers':
                if (freeQtyConfig(field.options)) {
                    // Quantité libre (+ / −) : un nombre qui respecte minimum, lots et maximum
                    const cfg = freeQtyConfig(field.options)!;
                    validator = z.preprocess(
                        (v) => (v === '' || v === null || v === undefined ? undefined : String(v)),
                        field.required ? z.string({ required_error: `${field.label} est requis` }) : z.string().optional()
                    ).refine(
                        (v: any) => v === undefined || freeQtyValid(cfg, parseInt(String(v), 10)),
                        `Quantité minimum ${cfg.min}${cfg.step > 1 ? `, par ${cfg.step}` : ''}${cfg.max ? `, maximum ${cfg.max}` : ''}`
                    );
                    break;
                }
                // falls through : packs fixes
            case 'single-select':
                validator = z.string();
                if (field.required) {
                    validator = validator.min(1, `${field.label} est requis`);
                } else {
                    validator = validator.optional();
                }

                if (field.options && field.options.length > 0) {
                    const validOptions = field.options.filter((opt: any) => !opt.disabled).map(opt => opt.label);
                    validator = validator.refine(
                        (val: string | undefined) => !val || validOptions.includes(val),
                        `Veuillez sélectionner une option valide pour ${field.label}`
                    );
                }
                break;

            case 'multi-select':
                validator = z.array(z.string());
                if (field.required) {
                    validator = validator.min(1, `Veuillez sélectionner au moins une option pour ${field.label}`);
                } else {
                    validator = validator.optional();
                }

                if (field.options && field.options.length > 0) {
                    const validOptions = field.options.filter((opt: any) => !opt.disabled).map(opt => opt.label);
                    validator = validator.refine(
                        (values: string[] | undefined) => !values || values.every(val => validOptions.includes(val)),
                        `Veuillez sélectionner des options valides pour ${field.label}`
                    );
                }
                break;
        }

        shape[field.id] = validator;
    }

    return z.object(shape);
}

// ===== 6. SCHÉMAS D'ACTION POUR LES FORMULAIRES PERSONNALISÉS =====

// Action pour activer/désactiver les demandes personnalisées
export const toggleCustomRequestsSchema = z.object({
    isCustomAccepted: z.string().transform((val) => val === 'true')
});

// Action pour mettre à jour le formulaire personnalisé
export const updateCustomFormSchema = z.object({
    title: z.string().max(200, 'Le titre ne peut pas dépasser 200 caractères').optional(),
    description: z.string().max(500, 'La description ne peut pas dépasser 500 caractères').optional(),
    customFields: z.array(customizationFieldSchema)
});

// ===== TYPES EXPORTÉS =====

export type FieldType = z.infer<typeof fieldTypeSchema>;
export type FormOption = z.infer<typeof formOptionSchema>;
export type FormField = z.infer<typeof formFieldSchema>;
export type CustomizationField = z.infer<typeof customizationFieldSchema>;
export type ProductForm = z.infer<typeof productFormSchema>;
export type CustomForm = z.infer<typeof customFormSchema>;
export type Form = z.infer<typeof formSchema>;
export type CustomizationResponse = z.infer<typeof customizationResponseSchema>;
export type ToggleCustomRequests = z.infer<typeof toggleCustomRequestsSchema>;
export type UpdateCustomForm = z.infer<typeof updateCustomFormSchema>;
