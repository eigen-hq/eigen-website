/**
 * Ersparnis mit Eigen je Teamgröße (Preise, Kapitel Ersparnis; Schieberegler in scripts/savings.ts).
 * Heute: Personen × TODAY_PER_PERSON (Office, Login, IT-Betreuung, Quellen in Preise.astro), dazu
 * bezahlte Apps und Services (zweiter Schieberegler) zu je APP pro Person und Monat, die mit Eigen
 * selbst betrieben werden. Plus Server zu je SERVER; Kostenlos und Pro bis etwa 10 Apps ein Server, Business
 * mit 20 bis 30 Apps zwei. Ein Tarif passt, solange Personen und bezahlte Apps in ihn passen.
 * Mit Eigen: Preis pro Person (tiers.ts), mindestens die Mindestzahl, höchstens der Deckel.
 */
import { euro, free, tier } from './tiers';

/** Marktpreise heute, pro Person und Monat. */
export const OFFICE = 13.6;
export const LOGIN = 5.7;
export const SUPPORT = 50;
export const TODAY_PER_PERSON = OFFICE + LOGIN + SUPPORT;
/** Betreuter Server, im Monat. */
export const SERVER = 150;
/** Bezahlte App oder bezahlter Service heute, pro Person und Monat. */
export const APP = 5;

export interface SavingPlan {
	id: string;
	/** Zusatz hinter der Personenzahl mit App-Zahl (erklärt die Server im Rechenweg). */
	label: string;
	perPerson: number;
	/** Höchstbetrag je Workspace und Monat (ohne: kein Deckel). */
	cap: number;
	/** Enthaltene Personen (Mindestzahl, die bezahlt wird). */
	people: number;
	/** Höchstzahl Personen; darüber passt der Tarif nicht mehr. */
	maxPeople: number;
	servers: number;
	/** Apps und Services, die der Tarif trägt; mehr bezahlte lassen sich nicht ersetzen. */
	apps: number;
	/** Preise noch offen → Beträge in eckigen Klammern (gelb). */
	open: boolean;
}

const paid = (id: string, servers: number, apps: number): SavingPlan => {
	const t = tier(id);
	return {
		id,
		label: `mit ${t.title}, bis ${apps} Apps und Services`,
		perPerson: t.price.perPerson ?? 0,
		cap: t.price.cap ?? Infinity,
		people: t.price.people ?? 0,
		maxPeople: t.maxPeople ?? Infinity,
		servers,
		apps,
		open: t.price.open ?? false,
	};
};

export const savingPlans: SavingPlan[] = [
	{ id: 'kostenlos', label: `kostenlos, bis ${free.apps} Apps und Services`, perPerson: 0, cap: Infinity, people: 0, maxPeople: free.people, servers: 1, apps: free.apps, open: false },
	paid('pro', 1, 10),
	paid('business', 2, 30),
];

export const TEAM = { min: 1, max: 100, start: 10 };
/** Bezahlte Apps und Services heute (zweiter Schieberegler). */
export const PAID = { min: 0, max: 30, start: 5 };

/** Bezahlte Personen, Kosten heute und mit Eigen im Monat, Ersparnis im Jahr (gerundet). */
export function saving(plan: SavingPlan, people: number, paid: number) {
	const billed = Math.max(people, plan.people);
	const today = people * (TODAY_PER_PERSON + paid * APP) + plan.servers * SERVER;
	const capped = billed * plan.perPerson > plan.cap;
	const eigen = capped ? plan.cap : billed * plan.perPerson;
	const year = (today - eigen) * 12;
	const step = year >= 1000 ? 100 : 10;
	return { billed, capped, today, eigen, year: Math.round(year / step) * step, fits: people <= plan.maxPeople && paid <= plan.apps };
}

/** „rund 9.400 €“, offen in eckigen Klammern. */
export const savingText = (plan: SavingPlan, year: number) =>
	plan.open ? `[rund ${euro(year)}]` : `rund ${euro(year)}`;

/** „1 Person“, „10 Personen“. */
export const peopleText = (n: number) => `${n} ${n === 1 ? 'Person' : 'Personen'}`;

/** „5 bezahlte Apps und Services“ (Legende am Regler). */
export const paidText = (n: number) => (n === 1 ? '1 bezahlte App oder Service' : `${n} bezahlte Apps und Services`);

/** Zeile unter jedem Tarif in Worten: „heute 1.093 € im Monat, mit Eigen 80 €“. */
export function monthText(plan: SavingPlan, people: number, paid: number) {
	const r = saving(plan, people, paid);
	return `heute ${euro(Math.round(r.today))} im Monat, mit Eigen ${euro(r.eigen)}`;
}
