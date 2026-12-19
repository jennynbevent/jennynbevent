import { groupByCart, cartSummary } from '$lib/cart/group';
import { redirect } from '@sveltejs/kit';
import type { Actions } from './$types';

export const load = async ({ locals, parent }) => {
    // ✅ OPTIMISÉ : Réutiliser les permissions du layout au lieu de refaire la requête
    const { permissions, shop, user } = await parent();

    if (!permissions.shopId) {
        redirect(303, '/onboarding');
    }

    if (!shop || !user) {
        redirect(303, '/onboarding');
    }

    // ✅ OPTIMISÉ : Un seul appel pour les métriques de commandes
    const { data: ordersMetrics, error: ordersError } = await locals.supabase.rpc('get_orders_metrics', {
        p_shop_id: shop.id
    });

    if (ordersError) {
        console.error('Error fetching orders metrics:', ordersError);
    }

    // Type assertion pour les métriques
    const metrics = ordersMetrics as any;

    // Chiffre d'affaires = ce que les clients ont vraiment payé : articles + frais de livraison
    // (commandes confirmées, prêtes ou terminées), sur 7, 30, 90 et 365 jours
    const DAY = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const { data: paidOrders, error: paidOrdersError } = await (locals.supabase as any)
        .from('orders')
        .select('created_at, total_amount, shipping_fee')
        .eq('shop_id', shop.id)
        .in('status', ['confirmed', 'ready', 'completed'])
        .gte('created_at', new Date(now - 365 * DAY).toISOString());
    if (paidOrdersError) console.error('Error fetching revenue:', paidOrdersError);
    const revenueSince = (days: number) => {
        const from = now - days * DAY;
        const sum = (paidOrders || []).reduce((t: number, o: any) => {
            if (new Date(o.created_at).getTime() < from) return t;
            return t + (Number(o.total_amount) || 0) + (Number(o.shipping_fee) || 0);
        }, 0);
        return Math.round(sum * 100) / 100;
    };
    const revenue = paidOrdersError
        ? { weekly: metrics?.weekly_revenue || 0, monthly: metrics?.monthly_revenue || 0, threeMonths: metrics?.three_months_revenue || 0, yearly: metrics?.yearly_revenue || 0 }
        : { weekly: revenueSince(7), monthly: revenueSince(30), threeMonths: revenueSince(90), yearly: revenueSince(365) };

    // Get popular active products (top 5 by sales) - Version corrigée
    const { data: popularProducts, error: popularProductsError } = await locals.supabase
        .from('orders')
        .select(`
			product_name,
			total_amount,
			status
		`)
        .eq('shop_id', shop.id)
        .not('product_id', 'is', null)  // Seulement les commandes avec nom de produit
        .eq('status', 'completed');  // Seulement les commandes terminées

    // Debug: Log des articles populaires
    if (popularProductsError) {
    } else {
    }

    // Process popular products data - Version corrigée
    const productSales = new Map();
    popularProducts?.forEach(item => {
        if (item.product_name) {
            const productName = item.product_name;
            const current = productSales.get(productName) || {
                product: { name: productName },
                totalQuantity: 0,
                totalRevenue: 0
            };
            current.totalQuantity += 1; // Chaque commande = 1 article
            current.totalRevenue += item.total_amount || 0;
            productSales.set(productName, current);
        }
    });

    // Sort by total quantity and take top 5
    const topProducts = Array.from(productSales.values())
        .sort((a, b) => b.totalQuantity - a.totalQuantity)
        .slice(0, 5);

    const { count: productsCount } = await locals.supabase
        .from('products')
        .select('*', { count: 'exact', head: true })
        .eq('shop_id', shop.id)
        .eq('is_active', true);

    // Commandes à vérifier + 5 dernières commandes (avec le mode de remise)
    // À traiter = paiements à confirmer + commandes « En cours » (un panier compte pour une commande)
    const { data: todoRows } = await (locals.supabase as any)
        .from('orders')
        .select('id, status, cart_ref')
        .eq('shop_id', shop.id)
        .in('status', ['to_verify', 'confirmed']);
    const todoKeys = (st: string) => new Set(((todoRows || []) as any[]).filter((r) => r.status === st).map((r) => r.cart_ref || r.id)).size;
    const toVerifyCount = todoKeys('to_verify');
    const inProgressCount = todoKeys('confirmed');

    const { data: latestOrders, error: latestOrdersError } = await (locals.supabase as any)
        .from('orders')
        .select('id, created_at, total_amount, shipping_fee, status, customer_name, customer_email, product_name, customization_data, pickup_date_end, cart_ref')
        .eq('shop_id', shop.id)
        .order('created_at', { ascending: false })
        .limit(40);

    if (latestOrdersError) {
        console.error('Error fetching latest orders:', latestOrdersError);
    }

    const recentRows = (latestOrders || metrics?.recent_orders || []).map((o: any) => {
        const mode = o?.customization_data?.['Mode de remise'];
        const modeLabel = typeof mode === 'string' ? mode : mode?.value ?? mode?.label ?? null;
        // Mode de remise réellement choisi par le client (avant : tout ce qui n'était pas « e-mail » s'affichait « Retrait (78) »)
        let delivery: string | null = null;
        if (modeLabel) {
            const m = String(modeLabel);
            if (/location/i.test(m)) delivery = 'Retrait (78) · Location';
            else if (/domicile/i.test(m)) delivery = 'Livraison';
            else if (/point|relais/i.test(m)) delivery = 'Point relais';
            else if (/mail/i.test(m)) delivery = 'Par e-mail';
            else if (/retrait/i.test(m)) delivery = 'Retrait (78)';
            else delivery = m;
        } else if (o?.pickup_date_end) {
            delivery = 'Retrait (78) · Location';
        }
        return {
            id: o.id,
            created_at: o.created_at,
            // Total payé par le client : article + frais de livraison
            total_amount: Math.round(((Number(o.total_amount) || 0) + (Number(o.shipping_fee) || 0)) * 100) / 100,
            status: o.status,
            customer_name: o.customer_name,
            customer_email: o.customer_email,
            product_name: o.product_name,
            delivery,
            cart_ref: o.cart_ref || null,
        };
    });
    // Un panier = une seule ligne (5 dernières commandes)
    const recentOrders = groupByCart(recentRows as any[])
        .slice(0, 5)
        .map((g) => {
            if (!g.isCart) return { ...g.first, items: null };
            const sum = cartSummary(g.items);
            return {
                ...g.first,
                product_name: `Panier · ${sum.count} articles`,
                total_amount: sum.total,
                status: sum.status,
                shipped: sum.shipped,
                delivery: (g.items as any[]).find((i) => i.delivery === 'Livraison' || i.delivery === 'Point relais')?.delivery || (g.first as any).delivery,
                items: g.items.map((i: any) => ({ id: i.id, name: i.product_name, status: i.status, delivery: i.delivery })),
            };
        });

    const currentPlan = null;
    const plans: Array<{ id: string; name: string; price: number; currency: string; stripePriceId?: string; features: string[]; limitations: string[]; popular: boolean; isFree: boolean }> = [];
    const hasLifetimePlan = false;

    return {
        user,
        shop,
        permissions,
        plans,
        currentPlan,
        hasLifetimePlan,
        metrics: {
            productsCount: productsCount ?? 0,
            recentOrders,
            toVerifyCount: toVerifyCount ?? 0,
            inProgressCount: inProgressCount ?? 0,
            ordersCount: {
                weekly: metrics?.weekly_count || 0,
                monthly: metrics?.monthly_count || 0,
                threeMonths: metrics?.three_months_count || 0,
                yearly: metrics?.yearly_count || 0
            },
            revenue: {
                weekly: revenue.weekly,
                monthly: revenue.monthly,
                threeMonths: revenue.threeMonths,
                yearly: revenue.yearly
            },
            deposit: {
                weekly: metrics?.weekly_deposit || 0,
                monthly: metrics?.monthly_deposit || 0,
                threeMonths: metrics?.three_months_deposit || 0,
                yearly: metrics?.yearly_deposit || 0
            },
            popularProducts: topProducts
        }
    };
};

export const actions: Actions = {
    // Actions disponibles pour le dashboard
}; 