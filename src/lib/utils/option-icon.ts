import {
	Hash, Palette, File, RectangleVertical, Ruler, Frame, Type, PenLine, Calendar, Image, QrCode, MessageSquareText,
	Sparkles, Gift, Mail, Heart, Cake, Flower2, Users, Presentation, Baby, Gem, Layers, Scissors
} from 'lucide-svelte';

/** Icône choisie automatiquement d'après le nom de la rubrique (le premier mot-clé trouvé gagne) */
const RULES: Array<[RegExp, any]> = [
	[/quantit|nombre de (carte|exemplaire|pi[eè]ce)|\blot\b/, Hash],
	[/qr/, QrCode],
	[/date|jour/, Calendar],
	[/photo|image|visuel/, Image],
	[/couleur|coloris|teinte/, Palette],
	[/papier|mati[eè]re/, File],
	[/format|dimension/, RectangleVertical],
	[/taille|\bcm\b|mesure|hauteur|largeur/, Ruler],
	[/cadre|porte.?carte/, Frame],
	[/police|[ée]criture|calligraph/, PenLine],
	[/message|citation|mot doux|d[ée]dicace/, MessageSquareText],
	[/finition|dorure|paillette|brillant|mat\b/, Sparkles],
	[/emballage|cadeau|sachet|ruban/, Gift],
	[/enveloppe|invitation|faire.?part/, Mail],
	[/th[eè]me|ambiance|style/, Heart],
	[/g[aâ]teau|topper|[aâ]ge/, Cake],
	[/fleur|bouquet/, Flower2],
	[/num[ée]ro/, Hash],
	[/invit[ée]s|personnes|tables?\b/, Users],
	[/chevalet|support|pr[ée]sentoir/, Presentation],
	[/b[ée]b[ée]|bapt[eê]me|naissance/, Baby],
	[/bijou|perle|cristal/, Gem],
	[/forme|d[ée]coupe/, Scissors],
	[/texte|ligne|pr[ée]nom|\bnom\b|initiale|titre/, Type]
];

export function optionIcon(label: string, type?: string) {
	if (type === 'quantity-tiers') return Hash;
	const l = (label || '').toLowerCase();
	for (const [re, icon] of RULES) if (re.test(l)) return icon;
	if (type === 'short-text' || type === 'long-text') return Type;
	if (type === 'number') return Hash;
	return Layers;
}
