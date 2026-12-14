/**
 * Registrieren mit gewähltem Tarif (SignUp.astro) bzw. Warteliste (Warteliste.astro, vor dem
 * Start): Der Anker hinter /signup bzw. /warteliste (#pro, #business) landet als data-plan an
 * <html>, CSS in SignUp zeigt dann den passenden Block, die Warteliste wählt den Plan vor. Seitenwechsel
 * laufen ohne Neuladen (HeroWords, ClientRouter), daher bei jedem Klick, Zurück/Vor und
 * Seitenaufbau neu bestimmen. Eingebunden in HeroLayout (Skripte im <template> liefen nie).
 */
import { signupPlans } from '../data/tiers';
import { waitlistPath } from '../data/launch';

const plans = new Set(signupPlans.map((t) => t.id));
const root = document.documentElement;
const paths = new Set(['/signup', waitlistPath]);

/** Tarif-Anker setzt den Tarif, andere Anker („#mail“) lassen ihn stehen. Ohne Anker zurück zu
 *  Kostenlos, außer man ist schon auf der Seite (keep). */
function apply(url: URL, keep: boolean) {
	if (url.origin !== location.origin || !paths.has(url.pathname)) return;
	const plan = url.hash.slice(1);
	if (plans.has(plan)) root.dataset.plan = plan;
	else if (!plan && !keep) delete root.dataset.plan;
}

document.addEventListener(
	'click',
	(event) => {
		const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
		if (link) apply(new URL(link.href, location.href), paths.has(location.pathname));
	},
	true,
);
addEventListener('popstate', () => apply(new URL(location.href), false));
document.addEventListener('astro:page-load', () => apply(new URL(location.href), false));
