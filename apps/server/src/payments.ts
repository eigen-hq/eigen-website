/**
 * Wie ein dazugebuchter Rechner bezahlt wird. Ein Zahlungsanbieter ist ein Eintrag hier: start
 * bekommt die Bestellung und sagt entweder „in Ordnung, starten“ oder schickt auf seine Zahlseite;
 * kommt das Geld (sein Webhook), ruft er paid (cells.ts). Mehr weiß der Rest nicht von ihm.
 *
 *   invoice  monatlich auf Rechnung, der Rechner startet sofort (Standard)
 *   test     eigene Zahlseite ohne Geld, um den Weg über eine Zahlseite auszuprobieren
 */
import { config } from './config';
import { say } from './language';

export interface Order {
	machine: string;
	company: string;
	email: string;
	/** Brutto je Monat, in Euro. */
	price: number;
	/** Hierhin zurück, bezahlt oder nicht. */
	back: string;
}

interface Payment {
	/** Satz auf der Bestellseite. */
	label(): string;
	start(order: Order): Promise<{ paid: true } | { redirect: string }>;
	/** Ohne Menschen, wenn die Zelle in ihrem Budget selbst bucht: true, wenn der Rechner starten darf. */
	charge(order: Omit<Order, 'back'>): Promise<boolean>;
}

const payments: Record<string, Payment> = {
	invoice: { label: () => say('Monatlich auf Rechnung', 'Monthly by invoice'), start: async () => ({ paid: true }), charge: async () => true },
	test: {
		label: () => say('Testzahlung, ohne Geld', 'Test payment, no money'),
		start: async (order) => ({ redirect: `/buchen/testzahlung?m=${order.machine}&zurueck=${encodeURIComponent(order.back)}` }),
		charge: async () => true,
	},
};

export const payment = () => {
	const p = payments[config.payment];
	if (!p) throw new Error(`PAYMENT=${config.payment} gibt es nicht`);
	return p;
};
