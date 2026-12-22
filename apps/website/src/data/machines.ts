/**
 * Rechner, die eine Zelle bei uns dazubucht. Die EINZIGE Stelle für Größen und Preise: Buchungsseite,
 * Mail, Abrechnung und die Console der Zelle (sie fragt danach) lesen von hier.
 *
 * ANNAHMEN, noch nicht beschlossen (22.12.2026). price ist brutto je Monat, wie auf der Preisseite.
 * Einkauf netto laut Preisliste IONOS vom 01.12.2026, je Monat (730 Stunden) mit fester IPv4 (5 €):
 *   m  Memory Cube M   0,032 €/h   28,36 €   → 59 € brutto sind 49,58 € netto
 *   l  Memory Cube L   0,061 €/h   49,53 €   → 99 € brutto sind 83,19 € netto
 *   xl Memory Cube XL  0,114 €/h   88,22 €   → 169 € brutto sind 142,02 € netto
 * Bei Hetzner kostet derselbe Rechner (CCX23) seit Juni 2026 rund 86 € netto: Diese Preise tragen
 * nur bei IONOS. Eine bestellte Maschine behält ihren Preis, auch wenn er sich hier ändert.
 *
 * size ist der Name in eigen-hosting (modules/ionos, sizes).
 */
export interface MachineSize {
	size: 'm' | 'l' | 'xl';
	/** Kerne, Arbeitsspeicher und Platte in GB. */
	cpu: number;
	memory: number;
	disk: number;
	/** Brutto je Monat, in Euro. */
	price: number;
}

export const machineSizes: MachineSize[] = [
	{ size: 'm', cpu: 4, memory: 16, disk: 240, price: 59 },
	{ size: 'l', cpu: 8, memory: 32, disk: 480, price: 99 },
	{ size: 'xl', cpu: 16, memory: 64, disk: 960, price: 169 },
];

/** Umsatzsteuer, für die Nettobeträge der Abrechnung. */
export const vat = 0.19;

/** So viele Rechner bestellt eine Zelle höchstens selbst (Schutz vor Versehen); mehr über uns. */
export const maxMachines = 5;

/** Was ein Rechner von sich nicht hergibt: Er hält Speicher für sich und Kubernetes zurück, und auf
 *  der Platte bleibt ein Viertel frei. Die Zelle nennt, was sie braucht; danach wählt fitting. */
const usable = { memory: 0.8, disk: 0.6 };

/** Die kleinste Größe, die deckt, was die Zelle braucht (Bytes, Kerne); sonst die größte. */
export function fitting(need: { memory?: number; cpu?: number; disk?: number }): MachineSize {
	const gb = 2 ** 30;
	return (
		machineSizes.find((m) => m.memory * gb * usable.memory >= (need.memory ?? 0) && m.cpu > (need.cpu ?? 0) && m.disk * gb * usable.disk >= (need.disk ?? 0)) ??
		machineSizes.at(-1)!
	);
}
