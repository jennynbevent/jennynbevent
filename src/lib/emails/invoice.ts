import { EmailContainer, EmailTitle, EmailParagraph } from './components';
import { escapeHtml } from './contact-message';

export function InvoiceEmail(d: { customerName: string; number: string; total: string; paidOn: string; logoUrl: string; shopColor?: string | null }): string {
	const first = escapeHtml(String(d.customerName || '').split(' ')[0] || '');
	return EmailContainer(
		`
		<div style="text-align: center; margin-bottom: 8px;"><img src="${d.logoUrl}" alt="Jnb event" width="80" height="80" style="display: inline-block; width: 80px; height: 80px;" /></div>
		${EmailTitle('Votre facture')}
		${EmailParagraph(`Bonjour ${first},<br /><br />Merci pour votre commande ! Vous trouverez ci-joint votre facture <strong>${escapeHtml(d.number)}</strong> d'un montant de <strong>${escapeHtml(d.total)}</strong>${d.paidOn ? `, réglée le ${escapeHtml(d.paidOn)}` : ''}.<br /><br />Pour toute question, répondez simplement à cet e-mail.<br /><br />À bientôt,<br />Jnb event`)}
	`,
		d.shopColor
	);
}
