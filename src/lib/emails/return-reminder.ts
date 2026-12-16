import { EmailContainer, EmailTitle, EmailParagraph, EmailNotice } from './components';
import { PICKUP_ADDRESS, PICKUP_MAPS_URL, PICKUP_PHONE, PICKUP_PHONE_TEL, PICKUP_PHONE_SENTENCE } from '$lib/utils/delivery';

export function ReturnReminderEmail({
	customerName,
	productName,
	units,
	returnMoment,
	caution,
	shopColor
}: {
	customerName: string;
	productName: string;
	units: number;
	returnMoment: string;
	caution: number;
	shopColor?: string | null;
}): string {
	const what = units > 1 ? `les ${units} « ${productName} »` : `« ${productName} »`;
	const cautionTxt = caution > 0 ? ' Votre caution vous sera rendue après vérification du matériel.' : '';
	return EmailContainer(
		`
		${EmailTitle('Petit rappel pour demain')}
		${EmailParagraph(`Bonjour ${customerName},<br /><br />Merci de rapporter ${what} <strong>demain, ${returnMoment}</strong>.${cautionTxt}`)}
		${EmailNotice(
			'Adresse de retour',
			`<a href="${PICKUP_MAPS_URL}" style="color: inherit;">${PICKUP_ADDRESS}</a><br /><span style="font-size: 13px;">📞 ${PICKUP_PHONE_SENTENCE} <a href="${PICKUP_PHONE_TEL}" style="color: inherit; font-weight: 600; white-space: nowrap;">${PICKUP_PHONE}</a>.</span>`,
			shopColor
		)}
		${EmailParagraph('Merci et à très bientôt !')}
	`,
		shopColor
	);
}
