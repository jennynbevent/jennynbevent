/**
 * Facture en PDF (A4), dessinée avec pdf-lib.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { SELLER, type InvoiceData } from './build';

const MAUVE = rgb(122 / 255, 79 / 255, 96 / 255);
const PINK = rgb(188 / 255, 144 / 255, 165 / 255);
const INK = rgb(0.13, 0.12, 0.12);
const GREY = rgb(0.47, 0.45, 0.46);
const LINE = rgb(0.92, 0.92, 0.92);
const SOFT = rgb(0.984, 0.965, 0.973);

const W = 595.28;
const H = 841.89;
const M = 45;

export const euroPdf = (n: number) =>
	(Math.round((Number(n) || 0) * 100) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' €';

export const dateFr = (iso: string | null | undefined) => {
	if (!iso) return '';
	const d = new Date(iso);
	const p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(d);
	const g = (t: string) => p.find((x) => x.type === t)?.value || '';
	return `${g('day')}/${g('month')}/${g('year')}`;
};

/** Garde seulement les caractères que la police sait écrire */
function clean(font: PDFFont, text: string): string {
	const s = String(text ?? '')
		.replace(/[\u202F\u00A0]/g, ' ')
		.replace(/[\u2018\u2019]/g, "'")
		.replace(/[\u201C\u201D]/g, '"')
		.replace(/\s+/g, ' ')
		.trim();
	let out = '';
	for (const ch of s) {
		try {
			font.encodeText(ch);
			out += ch;
		} catch {
			/* caractère non pris en charge (emoji…) */
		}
	}
	return out.replace(/\s+/g, ' ').trim();
}

function wrap(font: PDFFont, text: string, size: number, maxW: number): string[] {
	const words = clean(font, text).split(' ');
	const lines: string[] = [];
	let cur = '';
	for (const w of words) {
		const t = cur ? `${cur} ${w}` : w;
		if (font.widthOfTextAtSize(t, size) <= maxW) cur = t;
		else {
			if (cur) lines.push(cur);
			cur = w;
		}
	}
	if (cur) lines.push(cur);
	return lines.length ? lines : [''];
}

export async function renderInvoicePdf(inv: InvoiceData, number: string, logo: Uint8Array | null): Promise<Uint8Array> {
	const doc = await PDFDocument.create();
	doc.setTitle(`Facture ${number}`);
	doc.setAuthor(SELLER.brand);
	const reg = await doc.embedFont(StandardFonts.Helvetica);
	const bold = await doc.embedFont(StandardFonts.HelveticaBold);
	const serif = await doc.embedFont(StandardFonts.TimesRoman);
	let img: any = null;
	if (logo) {
		try {
			img = await doc.embedPng(logo);
		} catch {
			img = null;
		}
	}

	let page: PDFPage = doc.addPage([W, H]);
	const text = (s: string, x: number, y: number, size: number, font = reg, color = INK) => page.drawText(clean(font, s), { x, y, size, font, color });
	const right = (s: string, xr: number, y: number, size: number, font = reg, color = INK) => {
		const c = clean(font, s);
		page.drawText(c, { x: xr - font.widthOfTextAtSize(c, size), y, size, font, color });
	};
	const center = (s: string, y: number, size: number, font = reg, color = GREY) => {
		const c = clean(font, s);
		page.drawText(c, { x: (W - font.widthOfTextAtSize(c, size)) / 2, y, size, font, color });
	};
	const footer = () => {
		page.drawLine({ start: { x: M, y: 70 }, end: { x: W - M, y: 70 }, thickness: 0.6, color: LINE });
		center(SELLER.legal, 56, 7.5);
		center(`SIRET ${SELLER.siret} · ${SELLER.street}, ${SELLER.city} · ${SELLER.email} · ${SELLER.phone}`, 45, 7.5);
		center(SELLER.vat, 34, 7.5);
	};

	// En-tête : logo + marque
	let y = H - M;
	const L = 68;
	if (img) page.drawImage(img, { x: M, y: y - L, width: L, height: L });
	const bx = img ? M + L + 14 : M;
	text(SELLER.brand, bx, y - L / 2 + 2, 28, serif, MAUVE);
	text(SELLER.tagline, bx, y - L / 2 - 14, 9.5, reg, GREY);
	// Facture n°
	right('Facture', W - M, y - 26, 30, serif, MAUVE);
	right(`N° ${number}`, W - M, y - 44, 9.5, bold, rgb(0.33, 0.33, 0.33));
	right(`Date : ${dateFr(inv.issuedAt)}`, W - M, y - 58, 9.5, reg, rgb(0.33, 0.33, 0.33));
	right(`Commande : #${inv.orderRef}`, W - M, y - 72, 9.5, reg, rgb(0.33, 0.33, 0.33));

	// Vendeur / Client
	y = H - M - 120;
	const col2 = M + 265;
	text('VENDEUR', M, y, 7.5, bold, MAUVE);
	text('CLIENT', col2, y, 7.5, bold, MAUVE);
	y -= 16;
	const seller = [SELLER.street, SELLER.city, SELLER.email];
	const client = [...inv.client.address, inv.client.email, inv.client.phone || ''].filter(Boolean);
	text(SELLER.brand, M, y, 10, bold);
	text(inv.client.name, col2, y, 10, bold);
	for (let i = 0; i < Math.max(seller.length, client.length); i++) {
		y -= 15;
		if (seller[i]) text(seller[i], M, y, 10);
		if (client[i]) text(client[i], col2, y, 10);
	}

	// Tableau
	const cQ = 360;
	const cU = 455;
	const cT = W - M;
	const head = (yy: number) => {
		text('DÉSIGNATION', M + 4, yy, 7.5, bold, MAUVE);
		right('QTÉ', cQ, yy, 7.5, bold, MAUVE);
		right('PRIX UNITAIRE', cU, yy, 7.5, bold, MAUVE);
		right('TOTAL', cT - 4, yy, 7.5, bold, MAUVE);
		page.drawLine({ start: { x: M, y: yy - 7 }, end: { x: W - M, y: yy - 7 }, thickness: 1.2, color: PINK });
	};
	y -= 36;
	head(y);
	y -= 7;
	const rows = [...inv.lines];
	if (inv.shipping) rows.push({ name: inv.shipping.label, details: inv.shipping.shippedAt ? [`Envoyée le ${dateFr(inv.shipping.shippedAt)}`] : [], qty: 1, unit: inv.shipping.fee, total: inv.shipping.fee });
	for (const row of rows) {
		const nameLines = wrap(reg, row.name, 10.5, cQ - M - 50);
		const det = row.details.flatMap((d) => wrap(reg, d, 8, cQ - M - 50)).slice(0, 6);
		const hgt = 14 + nameLines.length * 13 + det.length * 10;
		if (y - hgt < 200) {
			footer();
			page = doc.addPage([W, H]);
			y = H - M;
			head(y);
			y -= 7;
		}
		let yy = y - 17;
		right(String(row.qty), cQ, yy, 10.5);
		right(euroPdf(row.unit), cU, yy, 10.5);
		right(euroPdf(row.total), cT - 4, yy, 10.5);
		for (const l of nameLines) {
			text(l, M + 4, yy, 10.5);
			yy -= 13;
		}
		for (const d of det) {
			text(d, M + 4, yy + 2, 8, reg, GREY);
			yy -= 10;
		}
		y -= hgt;
		page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: LINE });
	}

	// Totaux
	if (y < 230) {
		footer();
		page = doc.addPage([W, H]);
		y = H - M;
	}
	const tx = W - M - 225;
	y -= 22;
	text('Total HT', tx + 4, y, 9.5);
	right(euroPdf(inv.total), cT - 4, y, 9.5);
	y -= 18;
	text('TVA', tx + 4, y, 9.5);
	right(euroPdf(0), cT - 4, y, 9.5);
	y -= 10;
	page.drawLine({ start: { x: tx, y }, end: { x: W - M, y }, thickness: 1.2, color: MAUVE });
	y -= 18;
	text('Total à payer', tx + 4, y, 11, bold, MAUVE);
	right(euroPdf(inv.total), cT - 4, y, 11, bold, MAUVE);
	y -= 16;
	right(SELLER.vat, W - M, y, 7.5, reg, GREY);

	// Paiement
	y -= 34;
	page.drawRectangle({ x: M, y: y - 10, width: W - 2 * M, height: 30, color: SOFT });
	const how = inv.method === 'carte' ? 'par carte bancaire' : 'par PayPal';
	const rest = Math.round((inv.total - inv.paid) * 100) / 100;
	const msg = rest > 0.009
		? `Acompte reçu le ${dateFr(inv.paidAt)} ${how} : ${euroPdf(inv.paid)} · Reste à régler au retrait : ${euroPdf(rest)}`
		: `Paiement reçu le ${dateFr(inv.paidAt)} ${how} · Payée`;
	text(msg, M + 12, y, 9.5, rest > 0.009 ? reg : bold);

	footer();
	return await doc.save();
}
