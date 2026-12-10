/**
 * Schieberegler „Teamgröße“ und „bezahlte Apps“ im Kapitel Ersparnis (Preise.astro): rechnet die
 * Zeilen je Tarif neu (data/savings.ts) und klappt Tarife zu, in die das Team nicht passt. Am Dokument
 * lauschen, weil der Inhalt erst beim Öffnen aus dem <template> kommt (PagePanel).
 */
import { PAID, TEAM, monthText, paidText, peopleText, saving, savingPlans, savingText } from '../data/savings';

/**
 * Ein Regler mit zwei Griffen (0 bis TEAM.max): Personen mindestens 1, bezahlte Apps höchstens
 * PAID.max. Beide sind unabhängig, Apps dürfen auch mehr sein als Personen.
 */
function update(root: Element) {
	const people = root.querySelector<HTMLInputElement>('[data-team-size]');
	const apps = root.querySelector<HTMLInputElement>('[data-paid-apps]');
	if (!people || !apps) return;
	const n = Math.max(TEAM.min, Number(people.value));
	const paid = Math.min(Number(apps.value), PAID.max);
	people.value = String(n);
	apps.value = String(paid);
	const track = people.parentElement as HTMLElement;
	track.style.setProperty('--people', String(n / TEAM.max));
	track.style.setProperty('--apps', String(paid / TEAM.max));
	const peopleOut = root.querySelector('[data-team-size-out]');
	if (peopleOut) peopleOut.textContent = peopleText(n);
	const appsOut = root.querySelector('[data-paid-apps-out]');
	if (appsOut) appsOut.textContent = paidText(paid);
	for (const row of root.querySelectorAll<HTMLElement>('[data-plan-row]')) {
		const plan = savingPlans.find((p) => p.id === row.dataset.planRow);
		if (!plan) continue;
		const r = saving(plan, n, paid);
		row.toggleAttribute('data-off', !r.fits);
		row.querySelectorAll('[data-team]').forEach((el) => (el.textContent = peopleText(n)));
		row.querySelectorAll('[data-month]').forEach((el) => (el.textContent = monthText(plan, n, paid)));
		const year = row.querySelector('[data-year]');
		// Angabe rendert offen ein <mark> (gelb), sonst reinen Text: den innersten Träger treffen.
		const target = year?.firstElementChild ?? year;
		if (target) target.textContent = savingText(plan, r.year);
	}
}

document.addEventListener('input', (event) => {
	const input = event.target;
	if (!(input instanceof HTMLInputElement) || !input.matches('[data-team-size], [data-paid-apps]')) return;
	const root = input.closest('[data-savings]');
	if (root) update(root);
});
