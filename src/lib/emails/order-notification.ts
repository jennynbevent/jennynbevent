import { formatDateTimeForEmail, generateInstagramEmailRow } from '$lib/utils/email-formatters';
import { EmailContainer, EmailHeader, EmailFooter, EmailTitle, EmailParagraph, EmailButton, EmailTable, amountRows, rentalRows, rentalNotice } from './components';
import type { OrderEmailExtras } from './order-extras';
import { formatRentalMoment } from '$lib/utils/rental';
import { EMAIL_SPACING, EMAIL_COLORS, EMAIL_TYPOGRAPHY } from './styles';

interface OrderNotificationProps {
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
}

export function OrderNotificationEmail({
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
}: OrderNotificationProps) {
    const header = EmailHeader({
        logoUrl: undefined,
        logoAlt: 'Jennynbevent',
        type: 'pastry',
    });

    const isRental = !!pickupDateEnd;
    const title = EmailTitle(isRental ? 'Nouvelle location payée 📦' : 'Nouvelle commande payée 🎉');
    const pickupLabel = formatDateTimeForEmail(pickupDate, pickupTime, pickupDateEnd);

    const intro = isRental
        ? EmailParagraph(
              `Vous avez reçu une nouvelle location de <strong>${customerName}</strong>, payée par carte : le paiement est garanti et le client a déjà reçu sa confirmation.<br /><br />Elle vous attend dans « À traiter ». Récupération du matériel prévue le <strong>${formatRentalMoment(pickupDate, pickupTime)}</strong>.`
          )
        : EmailParagraph(
        `Vous avez reçu une nouvelle commande de <strong>${customerName}</strong>, payée par carte : le paiement est garanti et le client a déjà reçu sa confirmation.<br /><br />Elle vous attend dans « À traiter » : cliquez sur « J'ai reçu le paiement » pour la passer en préparation. À préparer pour le <strong>${pickupLabel}</strong>.`
    );

    const customerInfoRows = [
        { label: 'Nom', value: customerName },
        { label: 'Email', value: `<a href="mailto:${customerEmail}" style="color: ${EMAIL_COLORS.accent.primary};">${customerEmail}</a>` },
    ];
    if (customerInstagram) {
        customerInfoRows.push({ label: 'Instagram', value: `<a href="https://instagram.com/${customerInstagram.replace('@', '')}" style="color: ${EMAIL_COLORS.accent.primary};">${customerInstagram}</a>` });
    }
    const customerInfo = EmailTable(customerInfoRows);

    const orderDetails = EmailTable([
        { label: 'Article', value: productName },
        ...(isRental
            ? rentalRows(pickupDate, pickupTime, pickupDateEnd, extras, { phone: true })
            : [{ label: 'Date de retrait', value: formatDateTimeForEmail(pickupDate, pickupTime, pickupDateEnd) }]),
        ...amountRows(totalAmount, paidAmount, { total: 'Total', paid: 'Acompte reçu' }),
    ]);

    const ctaSection = `
        <div style="text-align: center; margin: ${EMAIL_SPACING['2xl']} 0;">
            <p style="margin-bottom: ${EMAIL_SPACING.md}; color: ${EMAIL_COLORS.neutral[700]}; font-size: 14px;">Retrouvez cette commande dans votre tableau de bord</p>
            ${EmailButton({
        href: dashboardUrl,
        text: 'Voir la commande',
        variant: 'primary',
    })}
        </div>
    `;

    const footer = EmailFooter({
        orderId,
        date,
        showOrderId: true,
        showRequestId: false,
    });

    return EmailContainer(
        `
            ${header}
            ${title}
            ${intro}
            ${customerInfo}
            ${orderDetails}
            ${isRental ? rentalNotice(totalAmount, paidAmount, pickupDateEnd, extras, 'shop') : ''}
            ${ctaSection}
            ${footer}
        `
    );
}