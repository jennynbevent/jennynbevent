import { z } from 'zod';
import { uuidSchema, descriptionSchema, priceSchema, urlSchema, productNameSchema } from './common';

/**
 * Schémas de validation pour les produits
 * Gère la création, mise à jour et gestion des produits de pâtisserie
 */

// ===== SCHÉMAS D'IMAGES DE PRODUIT =====

// Schéma pour une image de produit
export const productImageSchema = z.object({
    id: uuidSchema.optional(),
    image_url: urlSchema,
    public_id: z.string().optional(),
    display_order: z.number().int().min(0).max(2).default(0)
});

// ===== SCHÉMAS DE PRODUITS =====

// Produit de base
export const productBaseSchema = z.object({
    id: uuidSchema,
    shop_id: uuidSchema,              // Lien vers la boutique
    name: productNameSchema,          // Nom du produit (sans chiffres)
    description: descriptionSchema,   // Description (optionnelle, max 1000 caractères)
    image_url: urlSchema,             // Image du produit (optionnelle) - DEPRECATED: utiliser product_images
    base_price: priceSchema,          // Prix de base (0 à 10 000€)
    category_id: uuidSchema,          // Lien vers la catégorie
    form_id: uuidSchema,              // Lien vers le formulaire de personnalisation
    cake_type: z.string().max(50, 'Le type d\'article ne doit pas dépasser 50 caractères').optional().nullable(), // Type d'article (anniversaire, mariage, etc.)
    min_days_notice: z.preprocess(
        (val) => {
            // Convertir string → number avant validation
            if (typeof val === 'string') {
                const num = parseInt(val);
                return isNaN(num) ? val : num; // Retourner val si pas un nombre pour que Zod gère l'erreur
            }
            return val;
        },
        z.number({
            required_error: 'Le délai est requis',
            invalid_type_error: 'Le délai doit être un nombre'
        }).int().min(0, 'Le délai minimum doit être positif').max(365, 'Le délai maximum est de 365 jours')
    ),
    deposit_percentage: z.preprocess(
        (val) => {
            // Convertir string → number avant validation
            if (typeof val === 'string') {
                const num = parseInt(val);
                return isNaN(num) ? val : num;
            }
            return val;
        },
        z.number({
            required_error: 'Le pourcentage d\'acompte est requis',
            invalid_type_error: 'Le pourcentage d\'acompte doit être un nombre'
        }).int().min(0, 'Le pourcentage doit être entre 0 et 100').max(100, 'Le pourcentage doit être entre 0 et 100')
    ).default(100),
    booking_type: z.enum(['pickup', 'reservation']).default('pickup'),
    // Affiche le choix du mode de remise et l'ajout du QR code sur la page du produit
    show_delivery_options: z.boolean().default(false), // = afficher « Votre QR code »
    show_photo_upload: z.boolean().default(false), // = afficher « Votre photo »
    // Taille de colis pour l'envoi Colissimo
    parcel_size: z.enum(['small', 'medium', 'large', 'xlarge', 'pickup_only', 'email']).default('medium'),
    // Délai d'envoi Colissimo (jours) ; vide = délai de commande minimum
    ship_days: z.preprocess(
        (val) => (val === '' || val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val)) ? null : typeof val === 'string' ? parseInt(val, 10) : val),
        z.number().int().min(0, 'Le délai doit être positif').max(365, 'Délai trop long').nullable()
    ).default(null),
    // Disponibilité en boutique (sans cacher l'article)
    availability: z.enum(['available', 'soon', 'unavailable']).default('available'),
    // Locations : exemplaires, jours de battement, rappel la veille du retour
    rental_units: z.preprocess(
        (val) => (val === '' || val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val)) ? 1 : typeof val === 'string' ? parseInt(val, 10) : val),
        z.number().int('Nombre entier').min(1, 'Minimum 1').max(10000, 'Maximum 10000')
    ).default(1),
    rental_buffer_days: z.preprocess(
        (val) => (val === '' || val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val)) ? 0 : typeof val === 'string' ? parseInt(val, 10) : val),
        z.number().int('Nombre entier').min(0, 'Minimum 0').max(60, 'Maximum 60')
    ).default(0),
    return_reminder: z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean()).default(false),
    rental_tolerance_hours: z.preprocess(
        (val) => (val === '' || val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val)) ? 2 : typeof val === 'string' ? parseInt(val, 10) : val),
        z.number().int().min(0).max(12)
    ).default(2),
    // Gestion de stock (articles en quantité limitée)
    track_stock: z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean()).default(false),
    stock_quantity: z.preprocess(
        (val) => (val === '' || val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val)) ? 0 : typeof val === 'string' ? parseInt(val, 10) : val),
        z.number().int('Nombre entier').min(0, 'Minimum 0').max(100000, 'Maximum 100000')
    ).default(0),
    stock_alert: z.preprocess(
        (val) => (val === '' || val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val)) ? 3 : typeof val === 'string' ? parseInt(val, 10) : val),
        z.number().int('Nombre entier').min(0, 'Minimum 0').max(100000, 'Maximum 100000')
    ).default(3),
    min_reservation_days: z.preprocess(
        (val) => {
            if (val === '' || val === undefined) return undefined;
            if (typeof val === 'string') {
                const num = parseInt(val, 10);
                return isNaN(num) ? val : num;
            }
            return val;
        },
        z.number().int().min(0, 'Minimum 0').max(365, 'Maximum 365 jours').default(1).optional()
    ),
    // Location : nombre de jours maximum (0 = sans limite) et caution à remettre au retrait
    max_reservation_days: z.preprocess(
        (val) => (val === '' || val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val)) ? 0 : typeof val === 'string' ? Number(val.replace(',', '.')) : val),
        z.number().int('Nombre de jours entier').min(0, 'Minimum 0').max(365, 'Maximum 365 jours')
    ).default(0),
    caution_amount: z.preprocess(
        (val) => (val === '' || val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val)) ? 0 : typeof val === 'string' ? Number(val.replace(',', '.')) : val),
        z.number().min(0, 'Montant positif').max(100000, 'Montant trop élevé')
    ).default(0)
});

// Création d'un nouveau produit
export const createProductSchema = productBaseSchema.omit({
    id: true,
    shop_id: true,
    image_url: true // Retiré car on utilise maintenant product_images
});
// Note: images ne sont pas dans le schéma car elles sont gérées manuellement via FormData

// Mise à jour d'un produit
export const updateProductSchema = productBaseSchema.pick({
    name: true,
    description: true,
    base_price: true,
    category_id: true,
    form_id: true,
    cake_type: true,
    min_days_notice: true,
    deposit_percentage: true,
    booking_type: true,
    min_reservation_days: true,
    max_reservation_days: true,
    caution_amount: true,
    show_delivery_options: true,
    show_photo_upload: true,
    parcel_size: true,
    ship_days: true,
    availability: true,
    track_stock: true,
    rental_units: true,
    rental_buffer_days: true,
    return_reminder: true,
    rental_tolerance_hours: true,
    stock_quantity: true,
    stock_alert: true
});
// Note: images ne sont pas dans le schéma car elles sont gérées manuellement via FormData

// ===== TYPES EXPORTÉS =====

export type ProductBase = z.infer<typeof productBaseSchema>;
export type CreateProduct = z.infer<typeof createProductSchema>;
export type UpdateProduct = z.infer<typeof updateProductSchema>;
