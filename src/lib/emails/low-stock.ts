import { EmailContainer, EmailTitle, EmailParagraph, EmailButton } from './components';

export function LowStockEmail({ productName, left, customerName, editUrl }: { productName: string; left: number; customerName?: string | null; editUrl: string }): string {
	const intro =
		left <= 0
			? `« <strong>${productName}</strong> » est maintenant en <strong>rupture de stock</strong>${customerName ? ` après la commande de ${customerName}` : ''}. Il apparaît comme « Rupture de stock » sur votre site.`
			: `Il ne reste plus que <strong>${left}</strong> « <strong>${productName}</strong> »${customerName ? ` après la commande de ${customerName}` : ''}.`;
	return EmailContainer(`
		${EmailTitle(left <= 0 ? `Rupture de stock : ${productName}` : `Stock bas : ${productName}`)}
		${EmailParagraph(intro)}
		${EmailParagraph('Pensez à réapprovisionner, puis mettez à jour la quantité dans votre tableau de bord.')}
		${EmailButton({ href: editUrl, text: 'Modifier le stock' })}
	`);
}
