/**
 * Bezahlte Tarife und Enterprise, gemeinsam für Preise (Kapitel je Tarif) und Registrieren
 * (gewählter Tarif oben, über /signup#pro bzw. /signup#business). Kostenlos steht mit eigenen
 * Symbolen direkt in Preise und SignUp. Werte in eckigen Klammern sind offen (Angabe, gelb).
 */
import { lang } from './lang';

/** Symbole der Vorteile, Dateien in assets/signup und assets/pricing. */
export type BenefitIcon = 'domain' | 'storage' | 'apps' | 'workspace' | 'servers' | 'cluster' | 'migration';

export interface Tier {
	id: string;
	title: string;
	hint: string;
	/**
	 * Bruttopreis (inkl. MwSt.) pro Person und Monat, abgerechnet mindestens people Personen (steht klein unter dem Preis).
	 * cap: Höchstbetrag je Workspace und Monat. open: Betrag noch offen (gelb). Ohne perPerson
	 * nur text (Enterprise „Auf Anfrage“).
	 */
	price: { perPerson?: number; people?: number; cap?: number; open?: boolean; text?: string };
	/** Höchstzahl Personen im Workspace (ohne: beliebig viele). */
	maxPeople?: number;
	/** Knopf auf der Preisseite; ohne href vorerst ohne Ziel (Enterprise in Arbeit). */
	action: { label: string; href?: string };
	/** Tarif, dessen Vorteile mit drin sind („Alles aus Kostenlos, dazu:“). */
	base?: string;
	/** Vorteile mit Symbol (Schlüssel in TierDetails), wie bei Kostenlos. */
	benefits: { icon: BenefitIcon; text: string }[];
}

/** Was Kostenlos umfasst. Die einzige Stelle dafür: Preisseite, Registrieren, AGB, FAQ, Rechner und llms.txt lesen von hier. */
export const free = { people: 5, storage: '100 GB', minApps: 2, apps: 4 };

export const tiers: Tier[] = [
	{
		id: 'pro',
		title: 'Pro',
		hint: 'Professionell unter eigenem Namen',
		price: { perPerson: 8, people: 5, cap: 200 },
		maxPeople: 50,
		action: { label: 'Pro', href: '/signup#pro' },
		base: 'Kostenlos',
		benefits: [
			{ icon: 'domain', text: 'Eigene Domain für Apps und Mail' },
			{ icon: 'storage', text: '1 TB Speicher für den Workspace' },
			{ icon: 'apps', text: 'Leistung für 6–10 Apps und Services' },
			{ icon: 'workspace', text: 'Platform und Workspace für bis zu 50 Personen' },
		],
	},
	{
		id: 'business',
		title: 'Business',
		hint: 'Das ganze Unternehmen auf einer Plattform',
		price: { perPerson: 12, people: 10 },
		action: { label: 'Business', href: '/signup#business' },
		base: 'Pro',
		benefits: [
			{ icon: 'storage', text: '3 TB Speicher für den Workspace' },
			{ icon: 'apps', text: 'Leistung für 20–30 Apps und Services' },
			{ icon: 'workspace', text: 'Platform und Workspace für beliebig viele Personen' },
		],
	},
	/* Enterprise vorerst ausgeblendet (Knopf hat noch kein Ziel). Zum Aktivieren einkommentieren
	   und in navigation.ts „Enterprise“ wieder in die Kapitel von Preise aufnehmen.
	{
		id: 'enterprise',
		title: 'Enterprise',
		hint: 'Volle Kontrolle auf eigenen Servern',
		price: { text: 'Auf Anfrage' },
		base: 'Business',
		action: { label: 'Anfragen' },
		benefits: [
			{ icon: 'servers', text: 'Installation auf eigenen Servern' },
			{ icon: 'cluster', text: 'Mehrere Server im Verbund' },
			{ icon: 'migration', text: 'Begleitung beim Umstieg' },
		],
	},
	*/
];

export const tier = (id: string) => tiers.find((t) => t.id === id)!;

/** Tarife, die man beim Registrieren wählen kann (Anker hinter /signup). */
export const signupPlans = tiers.filter((t) => t.action.href?.startsWith('/signup#'));

/** Betrag in Euro, wie in der Sprache üblich („1.234 €“, „€1,234“), offen in eckigen Klammern. */
export const euro = (value: number, open = false, language = lang) => {
	const number = value.toLocaleString(language === 'en' ? 'en-US' : 'de-DE', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
	const text = language === 'en' ? `€${number}` : `${number} €`;
	return open ? `[${text}]` : text;
};

/** Text in Stücke: eckige Klammern werden zur offenen Angabe, der Rest bleibt Text. */
export const parts = (text: string) => text.split(/(\[[^\]]+\])/).filter(Boolean);
