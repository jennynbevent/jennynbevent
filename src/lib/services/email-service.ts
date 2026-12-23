import { Resend } from 'resend';
import { env } from '$env/dynamic/private';

// Clé Resend : si absente, les emails ne partent pas (erreur silencieuse côté Resend).
// Vérifier en prod : Vercel > Settings > Environment Variables > RESEND_API_KEY
let _resend: Resend | null = null;
function getResend(): Resend | null {
	if (_resend) return _resend;
	const key = env.RESEND_API_KEY;
	if (!key || key.trim() === '') {
		console.error(
			'[EmailService] RESEND_API_KEY manquante ou vide. Les emails (commandes, devis, etc.) ne seront pas envoyés. Définir la variable en production (ex. Vercel > Settings > Environment Variables).'
		);
		return null;
	}
	_resend = new Resend(key);
	return _resend;
}

// Templates d'emails
import { OrderConfirmationEmail } from '$lib/emails/order-confirmation';
import { OrderReadyEmail } from '$lib/emails/order-ready';
import { OrderNotificationEmail } from '$lib/emails/order-notification';
import { OrderPendingVerificationClientEmail } from '$lib/emails/order-pending-verification-client';
import { OrderPendingVerificationPastryEmail } from '$lib/emails/order-pending-verification-pastry';
import { QuoteConfirmationEmail } from '$lib/emails/quote-confirmation';
import { QuotePaymentEmail } from '$lib/emails/quote-payment';
import { QuoteSentEmail } from '$lib/emails/quote-sent';
import { QuoteRejectedEmail } from '$lib/emails/quote-rejected';
import { CustomRequestConfirmationEmail } from '$lib/emails/custom-request-confirmation';
import { CustomRequestNotificationEmail } from '$lib/emails/custom-request-notification';
import { RequestRejectedEmail } from '$lib/emails/request-rejected';
import { OrderCancelledEmail } from '$lib/emails/order-cancelled';
import { ContactConfirmationEmail } from '$lib/emails/contact-confirmation';
import { ContactNotificationEmail } from '$lib/emails/contact-notification';
import { PaymentFailedNotificationEmail } from '$lib/emails/payment-failed-notification';
import { CriticalErrorNotificationEmail } from '$lib/emails/critical-error-notification';
import { MarketingCampaignEmail } from '$lib/emails/marketing-campaign';
import type { OrderEmailExtras } from '$lib/emails/order-extras';
import { sendPushToAll, euros, pathOf } from '$lib/push';
import { CartCustomerEmail, ParcelShippedEmail, ParcelArrivedEmail, CartOwnerEmail, type CartEmailData } from '$lib/emails/cart';
import { InvoiceEmail } from '$lib/emails/invoice';
import { ContactMessageNotificationEmail, ContactMessageCopyEmail, ContactReplyEmail } from '$lib/emails/contact-message';

export class EmailService {
    /**
     * Envoie un email de confirmation de commande au client
     */
    static async sendOrderConfirmation({
        customerEmail,
        customerName,
        shopName,
        shopLogo,
        productName,
        pickupDate,
        pickupTime,
        pickupDateEnd,
        totalAmount,
        paidAmount,
        remainingAmount,
        orderId,
        orderUrl,
        date,
        shopColor,
        extras,
    }: {
        customerEmail: string;
        customerName: string;
        shopName: string;
        shopLogo?: string;
        productName: string;
        pickupDate: string;
        pickupTime?: string | null;
        pickupDateEnd?: string | null;
        totalAmount: number;
        paidAmount: number;
        remainingAmount: number;
        orderId: string;
        orderUrl: string;
        date: string;
        shopColor?: string | null;
        extras?: OrderEmailExtras;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [customerEmail],
                subject: `${pickupDateEnd ? 'Votre location est confirmée' : 'Votre commande est confirmée'} – ${productName}`,
                html: OrderConfirmationEmail({
                    customerName,
                    shopName,
                    shopLogo,
                    productName,
                    pickupDate,
                    pickupTime,
                    pickupDateEnd,
                    totalAmount,
                    paidAmount,
                    remainingAmount,
                    orderId,
                    orderUrl,
                    date,
                    shopColor,
                    extras,
                })
            });

            if (error) {
                console.error('Erreur envoi email confirmation commande:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendOrderConfirmation:', error);
            throw error;
        }
    }

    /**
     * Envoie un email au client pour une commande prête
     */
    static async sendOrderReady({
        customerEmail,
        customerName,
        shopName,
        shopLogo,
        productName,
        pickupDate,
        pickupTime,
        pickupDateEnd,
        totalAmount,
        paidAmount,
        remainingAmount,
        orderId,
        orderUrl,
        date,
        shopColor,
        extras,
    }: {
        customerEmail: string;
        customerName: string;
        shopName: string;
        shopLogo?: string;
        productName: string;
        pickupDate: string;
        pickupTime?: string | null;
        pickupDateEnd?: string | null;
        totalAmount: number;
        paidAmount: number;
        remainingAmount: number;
        orderId: string;
        orderUrl: string;
        date: string;
        shopColor?: string | null;
        extras?: OrderEmailExtras;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [customerEmail],
                ...(extras?.attachments?.length ? { attachments: extras.attachments } : {}),
                subject: `${pickupDateEnd ? 'Votre location est prête !' : 'Votre commande est prête !'} - ${productName}`,
                html: OrderReadyEmail({
                    customerName,
                    shopName,
                    shopLogo,
                    productName,
                    pickupDate,
                    pickupTime,
                    pickupDateEnd,
                    totalAmount,
                    paidAmount,
                    remainingAmount,
                    orderId,
                    orderUrl,
                    date,
                    shopColor,
                    extras,
                })
            });

            if (error) {
                console.error('Erreur envoi email commande prête:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendOrderReady:', error);
            throw error;
        }
    }

    /**
     * Envoie un email au client pour une commande en attente de vérification (PayPal.me)
     */
    static async sendOrderPendingVerificationClient({
        customerEmail,
        customerName,
        shopName,
        shopLogo,
        productName,
        pickupDate,
        pickupTime,
        pickupDateEnd,
        totalAmount,
        paidAmount,
        remainingAmount,
        orderId,
        orderUrl,
        orderRef,
        date,
        shopColor,
        extras,
    }: {
        customerEmail: string;
        customerName: string;
        shopName: string;
        shopLogo?: string;
        productName: string;
        pickupDate: string;
        pickupTime?: string | null;
        pickupDateEnd?: string | null;
        totalAmount: number;
        paidAmount: number;
        remainingAmount: number;
        orderId: string;
        orderUrl: string;
        orderRef: string;
        date: string;
        shopColor?: string | null;
        extras?: OrderEmailExtras;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [customerEmail],
                subject: `${pickupDateEnd ? 'Merci pour votre réservation' : 'Merci pour votre commande'} – ${productName}`,
                html: OrderPendingVerificationClientEmail({
                    customerName,
                    shopName,
                    shopLogo,
                    productName,
                    pickupDate,
                    pickupTime,
                    pickupDateEnd,
                    totalAmount,
                    paidAmount,
                    remainingAmount,
                    orderId,
                    orderUrl,
                    orderRef,
                    date,
                    shopColor,
                    extras,
                })
            });

            if (error) {
                console.error('Erreur envoi email client pending verification:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendOrderPendingVerificationClient:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification au pâtissier pour une commande en attente de vérification (PayPal.me)
     */
    static async sendOrderPendingVerificationPastry({
        pastryEmail,
        customerName,
        customerEmail,
        customerInstagram,
        productName,
        pickupDate,
        pickupTime,
        pickupDateEnd,
        totalAmount,
        paidAmount,
        remainingAmount,
        orderId,
        orderRef,
        dashboardUrl,
        date,
        extras,
    }: {
        pastryEmail: string;
        customerName: string;
        customerEmail: string;
        customerInstagram?: string;
        productName: string;
        pickupDate: string;
        pickupTime?: string | null;
        pickupDateEnd?: string | null;
        totalAmount: number;
        paidAmount: number;
        remainingAmount: number;
        orderId: string;
        orderRef: string;
        dashboardUrl: string;
        date: string;
        extras?: OrderEmailExtras;
    }) {
        // Notification sur l'appli de l'espace boutique (iPad…)
        await sendPushToAll({
            title: '🛍️ Nouvelle commande !',
            body: [productName, euros(totalAmount), customerName].filter(Boolean).join(' · '),
            url: pathOf(dashboardUrl),
            tag: 'order-' + orderId,
        });
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [pastryEmail],
                subject: pickupDateEnd ? `Nouvelle location - Vérification requise` : `Nouvelle commande - Vérification requise`,
                html: OrderPendingVerificationPastryEmail({
                    customerName,
                    customerEmail,
                    customerInstagram,
                    productName,
                    pickupDate,
                    pickupTime,
                    pickupDateEnd,
                    totalAmount,
                    paidAmount,
                    remainingAmount,
                    orderId,
                    orderRef,
                    dashboardUrl,
                    date,
                    extras,
                })
            });

            if (error) {
                console.error('Erreur envoi notification pâtissier pending verification:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendOrderPendingVerificationPastry:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification de nouvelle commande au pâtissier
     */
    static async sendLowStock({ to, productName, left, customerName, editUrl }: { to: string; productName: string; left: number; customerName?: string | null; editUrl: string }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { LowStockEmail } = await import('$lib/emails/low-stock');
            const { error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [to],
                subject: left <= 0 ? `Rupture de stock – ${productName}` : `Stock bas – ${productName}`,
                html: LowStockEmail({ productName, left, customerName, editUrl })
            });
            if (error) throw error;
            return { success: true };
        } catch (e) {
            console.error('[EmailService] low stock', e);
            return { success: false };
        }
    }

    static async sendOrderNotification({
        pastryEmail,
        customerName,
        customerEmail,
        customerInstagram,
        productName,
        pickupDate,
        pickupTime,
        pickupDateEnd,
        totalAmount,
        paidAmount,
        remainingAmount,
        orderId,
        dashboardUrl,
        date,
        extras,
    }: {
        pastryEmail: string;
        customerName: string;
        customerEmail: string;
        customerInstagram?: string;
        productName: string;
        pickupDate: string;
        pickupTime?: string | null;
        pickupDateEnd?: string | null;
        totalAmount: number;
        paidAmount: number;
        remainingAmount: number;
        orderId: string;
        dashboardUrl: string;
        date: string;
        extras?: OrderEmailExtras;
    }) {
        // Notification sur l'appli de l'espace boutique (iPad…)
        await sendPushToAll({
            title: '🛍️ Nouvelle commande !',
            body: [productName, euros(totalAmount), customerName].filter(Boolean).join(' · '),
            url: pathOf(dashboardUrl),
            tag: 'order-' + orderId,
        });
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [pastryEmail],
                subject: `${pickupDateEnd ? 'Nouvelle location payée' : 'Nouvelle commande payée'} – ${productName}`,
                html: OrderNotificationEmail({
                    customerName,
                    customerEmail,
                    customerInstagram,
                    productName,
                    pickupDate,
                    pickupTime,
                    pickupDateEnd,
                    totalAmount,
                    paidAmount,
                    remainingAmount,
                    orderId,
                    dashboardUrl,
                    date,
                    extras,
                })
            });

            if (error) {
                console.error('Erreur envoi notification commande:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendOrderNotification:', error);
            throw error;
        }
    }

    /**
     * Envoie un email de confirmation de devis au client
     */
    static async sendQuoteConfirmation({
        customerEmail,
        customerName,
        shopName,
        shopLogo,
        pickupDate,
        pickupTime,
        totalPrice,
        depositAmount,
        remainingAmount,
        orderId,
        orderUrl,
        date,
        shopColor,
    }: {
        customerEmail: string;
        customerName: string;
        shopName: string;
        shopLogo?: string;
        pickupDate: string;
        pickupTime?: string | null;
        totalPrice: number;
        depositAmount: number;
        remainingAmount: number;
        orderId: string;
        orderUrl: string;
        date: string;
        shopColor?: string | null;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: customerEmail,
                subject: `Commande personnalisée confirmée`,
                html: QuoteConfirmationEmail({
                    customerName,
                    shopName,
                    shopLogo,
                    pickupDate,
                    pickupTime,
                    pickupDateEnd,
                    totalPrice,
                    depositAmount,
                    remainingAmount,
                    orderId,
                    orderUrl,
                    date,
                    shopColor,
                })
            });

            if (error) {
                console.error('Erreur envoi confirmation devis:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendQuoteConfirmation:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification de paiement de devis au pâtissier
     */
    static async sendQuotePayment({
        pastryEmail,
        customerName,
        customerEmail,
        pickupDate,
        pickupTime,
        totalPrice,
        depositAmount,
        remainingAmount,
        orderId,
        dashboardUrl,
        date,
    }: {
        pastryEmail: string;
        customerName: string;
        customerEmail: string;
        pickupDate: string;
        pickupTime?: string | null;
        totalPrice: number;
        depositAmount: number;
        remainingAmount: number;
        orderId: string;
        dashboardUrl: string;
        date: string;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [pastryEmail],
                subject: `Paiement reçu - Commande personnalisée`,
                html: QuotePaymentEmail({
                    customerName,
                    customerEmail,
                    pickupDate,
                    pickupTime,
                    pickupDateEnd,
                    totalPrice,
                    depositAmount,
                    remainingAmount,
                    orderId,
                    dashboardUrl,
                    date,
                })
            });

            if (error) {
                console.error('Erreur envoi notification paiement devis:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendQuotePayment:', error);
            throw error;
        }
    }

    /**
     * Envoie un devis au client
     */
    static async sendQuote({
        customerEmail,
        customerName,
        shopName,
        shopLogo,
        quoteId,
        orderUrl,
        date,
        shopColor,
    }: {
        customerEmail: string;
        customerName: string;
        shopName: string;
        shopLogo?: string;
        quoteId: string;
        orderUrl: string;
        date: string;
        shopColor?: string | null;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: customerEmail,
                subject: `Votre devis est prêt !`,
                html: QuoteSentEmail({
                    customerName,
                    shopName,
                    shopLogo,
                    quoteId,
                    orderUrl,
                    date,
                    shopColor,
                })
            });

            if (error) {
                console.error('Erreur envoi devis:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendQuote:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification de devis refusé au client
     */
    static async sendQuoteRejected({
        pastryEmail,
        customerEmail,
        customerName,
        quoteId,
        orderUrl,
        date,
    }: {
        pastryEmail: string;
        customerEmail: string;
        customerName: string;
        quoteId: string;
        orderUrl: string;
        date: string;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: pastryEmail,
                subject: `Devis refusé`,
                html: QuoteRejectedEmail({
                    customerName,
                    customerEmail,
                    quoteId,
                    orderUrl,
                    date,
                })
            });

            if (error) {
                console.error('Erreur envoi devis refusé:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendQuoteRejected:', error);
            throw error;
        }
    }

    /**
     * Envoie une confirmation de demande personnalisée au client
     */
    static async sendCustomRequestConfirmation({
        customerEmail,
        customerName,
        shopName,
        shopLogo,
        requestId,
        orderUrl,
        date,
        shopColor,
    }: {
        customerEmail: string;
        customerName: string;
        shopName: string;
        shopLogo?: string;
        requestId: string;
        orderUrl: string;
        date: string;
        shopColor?: string | null;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: customerEmail,
                subject: `Demande personnalisée envoyée`,
                html: CustomRequestConfirmationEmail({
                    customerName,
                    shopName,
                    shopLogo,
                    requestId,
                    orderUrl,
                    date,
                    shopColor,
                })
            });

            if (error) {
                console.error('Erreur envoi confirmation demande personnalisée:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendCustomRequestConfirmation:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification de demande personnalisée au pâtissier
     */
    static async sendCustomRequestNotification({
        pastryEmail,
        customerName,
        customerEmail,
        customerInstagram,
        pickupDate,
        pickupTime,
        requestId,
        dashboardUrl,
        date,
    }: {
        pastryEmail: string;
        customerName: string;
        customerEmail: string;
        customerInstagram?: string;
        pickupDate: string;
        pickupTime?: string | null;
        requestId: string;
        dashboardUrl: string;
        date: string;
    }) {
        // Notification sur l'appli de l'espace boutique (iPad…)
        await sendPushToAll({
            title: '🛍️ Nouvelle commande !',
            body: [customerName, pickupDate ? 'pour le ' + pickupDate : ''].filter(Boolean).join(' · '),
            url: pathOf(dashboardUrl),
            tag: 'request-' + requestId,
        });
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: pastryEmail,
                subject: `Nouvelle demande personnalisée`,
                html: CustomRequestNotificationEmail({
                    customerName,
                    customerEmail,
                    customerInstagram,
                    pickupDate,
                    pickupTime,
                    pickupDateEnd,
                    requestId,
                    dashboardUrl,
                    date,
                })
            });

            if (error) {
                console.error('Erreur envoi notification demande personnalisée:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendCustomRequestNotification:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification de demande refusée au client
     */
    static async sendRequestRejected({
        customerEmail,
        customerName,
        shopName,
        shopLogo,
        reason,
        requestId,
        catalogUrl,
        date,
        shopColor,
    }: {
        customerEmail: string;
        customerName: string;
        shopName: string;
        shopLogo?: string;
        reason?: string;
        requestId: string;
        catalogUrl: string;
        date: string;
        shopColor?: string | null;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: customerEmail,
                subject: `Demande refusée`,
                html: RequestRejectedEmail({
                    customerName,
                    shopName,
                    shopLogo,
                    reason,
                    requestId,
                    catalogUrl,
                    date,
                    shopColor,
                })
            });

            if (error) {
                console.error('Erreur envoi demande refusée:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendRequestRejected:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification de commande annulée au client
     */
    static async sendOrderCancelled({
        customerEmail,
        customerName,
        shopName,
        shopLogo,
        orderId,
        orderUrl,
        date,
        chefMessage,
        willRefund = false,
        shopColor,
    }: {
        customerEmail: string;
        customerName: string;
        shopName: string;
        shopLogo?: string;
        orderId: string;
        orderUrl: string;
        date: string;
        chefMessage?: string;
        willRefund?: boolean;
        shopColor?: string | null;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: customerEmail,
                subject: `Commande annulée`,
                html: OrderCancelledEmail({
                    customerName,
                    shopName,
                    shopLogo,
                    orderId,
                    orderUrl,
                    date,
                    chefMessage,
                    willRefund,
                    shopColor,
                })
            });

            if (error) {
                console.error('Erreur envoi commande annulée:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendOrderCancelled:', error);
            throw error;
        }
    }

    /** Panier : e-mail au client (commande reçue ou confirmée) */
    static async sendCartCustomer(to: string, d: CartEmailData & { stage: 'pending' | 'confirmed' }) {
        const resend = getResend();
        if (!resend) return { success: false };
        const { error } = await resend.emails.send({
            from: `${d.shopName} <contact@jennynbevent.com>`,
            to,
            replyTo: 'contact@jennynbevent.com',
            subject: d.stage === 'confirmed' ? `Votre commande est confirmée – n° ${d.cartRef}` : `Commande reçue – n° ${d.cartRef}`,
            html: CartCustomerEmail(d),
        });
        if (error) console.error('[EmailService] panier (client):', error);
        return { success: !error };
    }

    /** Colissimo : « Votre colis est en route » */
    static async sendParcelShipped(to: string, d: Parameters<typeof ParcelShippedEmail>[0]) {
        const resend = getResend();
        if (!resend) return { success: false };
        const { error } = await resend.emails.send({
            from: `${d.shopName} <contact@jennynbevent.com>`,
            to,
            replyTo: 'contact@jennynbevent.com',
            subject: `📦 ${d.remaining?.length || d.previousParcels ? 'Un colis de votre commande' : 'Votre colis'} est en route – n° ${d.orderRef}`,
            html: ParcelShippedEmail(d),
        });
        if (error) console.error('[EmailService] colis en route:', error);
        return { success: !error };
    }

    /** Facture en PDF envoyée au client (bouton « Envoyer au client » du tableau de bord) */
    static async sendInvoice(to: string, d: Parameters<typeof InvoiceEmail>[0] & { pdf: Uint8Array }) {
        const resend = getResend();
        if (!resend) return { success: false };
        const { pdf, ...rest } = d;
        const { error } = await resend.emails.send({
            from: `Jnb event <contact@jennynbevent.com>`,
            to,
            replyTo: 'contact@jennynbevent.com',
            subject: `Votre facture ${d.number} – Jnb event`,
            html: InvoiceEmail(rest),
            attachments: [{ filename: `Facture-${d.number}.pdf`, content: Buffer.from(pdf) }],
        });
        if (error) console.error('[EmailService] facture:', error);
        return { success: !error };
    }

    /** Colissimo : « Votre colis vous attend » (point retrait) */
    static async sendParcelArrived(to: string, d: Parameters<typeof ParcelArrivedEmail>[0]) {
        const resend = getResend();
        if (!resend) return { success: false };
        const { error } = await resend.emails.send({
            from: `${d.shopName} <contact@jennynbevent.com>`,
            to,
            replyTo: 'contact@jennynbevent.com',
            subject: `🎉 Votre colis vous attend au point retrait – n° ${d.orderRef}`,
            html: ParcelArrivedEmail(d),
        });
        if (error) console.error('[EmailService] colis arrivé:', error);
        return { success: !error };
    }

    /** Panier : e-mail + notification pour toi */
    static async sendCartOwner(
        to: string | null,
        d: CartEmailData & { customerEmail: string; customerPhone?: string | null; paidByCard: boolean; info?: string | null; hasXlarge?: boolean }
    ) {
        await sendPushToAll({
            title: '🛍️ Nouvelle commande !',
            body: [d.items.length > 1 ? `${d.items.length} articles` : d.items[0]?.name, euros(d.total), d.customerName].filter(Boolean).join(' · '),
            url: pathOf(d.url),
            tag: 'cart-' + d.cartRef,
        });
        const resend = getResend();
        if (!resend || !to) return { success: false };
        const { error } = await resend.emails.send({
            from: 'Jnb Event <contact@jennynbevent.com>',
            to,
            replyTo: d.customerEmail,
            subject: `🛍️ Nouvelle commande – ${d.customerName} (${euros(d.total)})`,
            html: CartOwnerEmail(d),
        });
        if (error) console.error('[EmailService] panier (toi):', error);
        return { success: !error };
    }

    /**
     * Page Contact : nouveau message → e-mail + notification pour toi
     * (« Répondre » dans la messagerie répond directement au client)
     */
    static async sendContactMessageNotification(p: {
        to: string;
        name: string;
        email: string;
        phone?: string | null;
        message: string;
        photos: string[];
        dashboardUrl: string;
    }) {
        await sendPushToAll({
            title: '💬 Nouveau message',
            body: `${p.name} · « ${p.message.replace(/\s+/g, ' ').slice(0, 80)}${p.message.length > 80 ? '…' : ''} »`,
            url: pathOf(p.dashboardUrl),
            tag: 'message-' + p.dashboardUrl.split('/').pop(),
        });
        const resend = getResend();
        if (!resend) return { success: false };
        const { data, error } = await resend.emails.send({
            from: 'Jnb Event <contact@jennynbevent.com>',
            to: p.to,
            replyTo: p.email,
            subject: `💬 Nouveau message de ${p.name}`,
            html: ContactMessageNotificationEmail(p),
        });
        if (error) console.error('[EmailService] message contact (toi):', error);
        return { success: !error, messageId: data?.id };
    }

    /** Page Contact : copie du message pour le client */
    static async sendContactMessageCopy(p: {
        to: string;
        name: string;
        message: string;
        shopName: string;
        shopLogo?: string | null;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        const { data, error } = await resend.emails.send({
            from: `${p.shopName} <contact@jennynbevent.com>`,
            to: p.to,
            replyTo: 'contact@jennynbevent.com',
            subject: 'Nous avons bien reçu votre message',
            html: ContactMessageCopyEmail(p),
        });
        if (error) console.error('[EmailService] copie message contact:', error);
        return { success: !error, messageId: data?.id };
    }

    /** Ta réponse à un message, écrite depuis l'espace boutique */
    static async sendContactReply(p: {
        to: string;
        name: string;
        reply: string;
        originalMessage: string;
        shopName: string;
        shopLogo?: string | null;
    }) {
        const resend = getResend();
        if (!resend) return { success: false, error: "L'envoi d'e-mails n'est pas configuré." };
        const { data, error } = await resend.emails.send({
            from: `${p.shopName} <contact@jennynbevent.com>`,
            to: p.to,
            replyTo: 'contact@jennynbevent.com',
            subject: `Re : votre message à ${p.shopName}`,
            html: ContactReplyEmail(p),
        });
        if (error) console.error('[EmailService] réponse message contact:', error);
        return { success: !error, messageId: data?.id, error: error?.message };
    }

    /**
     * Envoie une confirmation de contact au client
     */
    static async sendContactConfirmation({
        customerName,
        customerEmail,
        message,
        subject
    }: {
        customerEmail: string;
        customerName: string;
        message: string;
        subject: string;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: customerEmail,
                subject: `Jennynbevent - Message reçu`,
                html: ContactConfirmationEmail({
                    name: customerName,
                    subject,
                    message,
                })
            });

            if (error) {
                console.error('Erreur envoi confirmation contact:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendContactConfirmation:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification de contact au pâtissier
     */
    static async sendContactNotification({
        customerName,
        customerEmail,
        subject,
        message,
        date,
    }: {
        customerName: string;
        customerEmail: string;
        subject: string;
        message: string;
        date: string;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: "contact@jennynbevent.com",
                subject: `Nouveau message - ${customerEmail}`,
                html: ContactNotificationEmail({
                    name: customerName,
                    email: customerEmail,
                    subject,
                    message,
                    date,
                })
            });

            if (error) {
                console.error('Erreur envoi notification contact:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendContactNotification:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification de paiement échoué au pâtissier
     */
    static async sendPaymentFailedNotification({
        pastryEmail,
        shopName,
        customerPortalUrl,
        date,
    }: {
        pastryEmail: string;
        shopName: string;
        customerPortalUrl: string;
        date: string;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [pastryEmail],
                subject: `Paiement échoué - Action requise`,
                html: PaymentFailedNotificationEmail({
                    shopName,
                    customerPortalUrl,
                    date,
                })
            });

            if (error) {
                console.error('Erreur envoi email paiement échoué:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendPaymentFailedNotification:', error);
            throw error;
        }
    }

    /**
     * Envoie un code OTP pour l'authentification admin
     */
    static async sendAdminOTP({
        email,
        code,
    }: {
        email: string;
        code: string;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [email],
                subject: 'Code de connexion admin - Jennynbevent',
                html: `
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset="utf-8">
                        <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    </head>
                    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                        <div style="background-color: #f9fafb; padding: 30px; border-radius: 8px;">
                            <h1 style="color: #1f2937; margin-top: 0;">Code de connexion admin</h1>
                            <p>Votre code de connexion pour accéder au dashboard admin est :</p>
                            <div style="background-color: #ffffff; border: 2px solid #e5e7eb; border-radius: 6px; padding: 20px; text-align: center; margin: 20px 0;">
                                <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #BC90A5;">${code}</span>
                            </div>
                            <p style="color: #6b7280; font-size: 14px;">Ce code est valide pendant 10 minutes.</p>
                            <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">Si vous n'avez pas demandé ce code, ignorez cet email.</p>
                        </div>
                    </body>
                    </html>
                `
            });

            if (error) {
                console.error('Erreur envoi email OTP admin:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendAdminOTP:', error);
            throw error;
        }
    }

    /**
     * Envoie une notification d'erreur critique à l'admin
     */
    static async sendCriticalErrorNotification({
        errorMessage,
        errorStack,
        errorName,
        severity,
        context,
        metadata,
        timestamp,
    }: {
        errorMessage: string;
        errorStack?: string;
        errorName: string;
        severity: 'critical' | 'error' | 'warning';
        context: Record<string, any>;
        metadata: Record<string, any>;
        timestamp: string;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const severityLabels = {
                critical: 'CRITIQUE',
                error: 'ERREUR',
                warning: 'AVERTISSEMENT'
            };

            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent Alerts <noreply@jennynbevent.com>',
                to: ['jennynbevent@gmail.com'],
                subject: `[${severityLabels[severity]}] ${errorName} - Jennynbevent`,
                html: CriticalErrorNotificationEmail({
                    errorMessage,
                    errorStack,
                    errorName,
                    severity,
                    context,
                    metadata,
                    timestamp,
                })
            });

            if (error) {
                console.error('Erreur envoi email notification erreur critique:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            // Ne pas logguer ici pour éviter les boucles infinies
            // Si l'envoi d'email échoue, on accepte la perte silencieuse
            throw error;
        }
    }

    /**
     * Envoie une notification de paiement d'affiliation au parrain
     */
    static async sendAffiliatePayoutNotification({
        pastryEmail,
        amount,
        commissionCount,
        periodMonth,
        periodYear,
        payoutDate,
    }: {
        pastryEmail: string;
        amount: number;
        commissionCount: number;
        periodMonth: string;
        periodYear: number;
        payoutDate: string;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            const { PUBLIC_SITE_URL } = await import('$env/static/public');

            // Formater le prix
            const formatPrice = (price: number): string => {
                return new Intl.NumberFormat('fr-FR', {
                    style: 'currency',
                    currency: 'EUR',
                }).format(price);
            };

            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <contact@jennynbevent.com>',
                to: [pastryEmail],
                subject: `Jennynbevent - 💰 Paiement de commissions d'affiliation - ${formatPrice(amount)}`,
                html: `
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset="utf-8">
                        <style>
                            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
                            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                            .header { background: #BC90A5; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
                            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
                            .amount { font-size: 32px; font-weight: bold; color: #BC90A5; text-align: center; margin: 20px 0; }
                            .info { background: white; padding: 15px; border-radius: 4px; margin: 15px 0; }
                            .info ul { margin: 10px 0; padding-left: 20px; }
                            .info li { margin: 5px 0; }
                            .footer { text-align: center; margin-top: 30px; color: #666; font-size: 12px; }
                            .button { display: inline-block; padding: 12px 24px; background: #BC90A5; color: white; text-decoration: none; border-radius: 4px; margin: 20px 0; }
                        </style>
                    </head>
                    <body>
                        <div class="container">
                            <div class="header">
                                <h1>💰 Paiement de commissions reçu</h1>
                            </div>
                            <div class="content">
                                <p>Bonjour,</p>
                                <p>Nous avons effectué le virement de tes commissions d'affiliation pour la période de <strong>${periodMonth} ${periodYear}</strong>.</p>
                                
                                <div class="amount">${formatPrice(amount)}</div>
                                
                                <div class="info">
                                    <p><strong>Détails du paiement :</strong></p>
                                    <ul>
                                        <li><strong>Montant total :</strong> ${formatPrice(amount)}</li>
                                        <li><strong>Nombre de commissions :</strong> ${commissionCount}</li>
                                        <li><strong>Période :</strong> ${periodMonth} ${periodYear}</li>
                                        <li><strong>Date de paiement :</strong> ${payoutDate}</li>
                                    </ul>
                                </div>
                                
                                <p>Le virement a été effectué sur ton compte bancaire via Stripe Connect. Il devrait arriver sous 1 à 3 jours ouvrés.</p>
                                
                                <div style="text-align: center;">
                                    <a href="${PUBLIC_SITE_URL}/dashboard/affiliation" class="button">Voir l'historique</a>
                                </div>
                                
                                <p>Merci de faire confiance à Jennynbevent ! 🎂</p>
                                
                                <div class="footer">
                                    <p>Jennynbevent - La plateforme pensée pour simplifier le quotidien des pâtissiers</p>
                                </div>
                            </div>
                        </div>
                    </body>
                    </html>
                `
            });

            if (error) {
                console.error('Erreur envoi email paiement affiliation:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendAffiliatePayoutNotification:', error);
            throw error;
        }
    }

    /**
     * No-op: affiliation désactivée (single-user site)
     */
    static async sendAffiliateActivationNotification(_params: {
        shopName: string;
        shopSlug: string;
        shopInstagram: string | null;
        shopTiktok: string | null;
        shopUrl: string;
        affiliateCode: string;
    }) {
        return { success: true, messageId: undefined };
    }

    /**
     * Envoie un email de campagne marketing à un destinataire
     */
    static async sendMarketingCampaign({
        recipientEmail,
        recipientName,
        subject,
        content,
        ctaText,
        ctaUrl,
    }: {
        recipientEmail: string;
        recipientName?: string;
        subject: string;
        content: string;
        ctaText?: string;
        ctaUrl?: string;
    }) {
        const resend = getResend();
        if (!resend) return { success: false };
        try {
            // Vérifier si l'utilisateur est désabonné
            try {
                const { data: contact, error: contactError } = await resend.contacts.get({ email: recipientEmail });

                if (!contactError && contact?.unsubscribed === true) {
                    console.log(`⏭️  ${recipientEmail} est désabonné, email non envoyé`);
                    return { success: true, skipped: true, messageId: null };
                }
            } catch (error) {
                // Si le contact n'existe pas ou erreur, on continue (première fois qu'on envoie)
                // Ne pas bloquer l'envoi en cas d'erreur de vérification
            }

            const date = new Date().toLocaleDateString('fr-FR', {
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            });

            const siteUrl = env.PUBLIC_SITE_URL || 'https://jennynbevent.com';
            const unsubscribeUrl = `${siteUrl}/unsubscribe?email=${encodeURIComponent(recipientEmail)}`;

            const { data, error } = await resend.emails.send({
                from: 'Jennynbevent <hello@jennynbevent.com>',
                to: [recipientEmail],
                subject: subject,
                html: MarketingCampaignEmail({
                    recipientName,
                    subject,
                    content,
                    ctaText,
                    ctaUrl,
                    date,
                    recipientEmail,
                }),
                headers: {
                    'List-Unsubscribe': `<${unsubscribeUrl}>, <mailto:hello@jennynbevent.com?subject=Unsubscribe&body=Please%20unsubscribe%20${encodeURIComponent(recipientEmail)}>`,
                    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
                }
            });

            if (error) {
                console.error('Erreur envoi email campagne marketing:', error);
                throw error;
            }

            return { success: true, messageId: data?.id };
        } catch (error) {
            console.error('Erreur EmailService.sendMarketingCampaign:', error);
            throw error;
        }
    }
}