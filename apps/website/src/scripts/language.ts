/**
 * Sprachlink (LanguageLink.astro): Menü und Panels wechseln die Adresse ohne Neuladen, darum steht
 * das Ziel erst fest, wenn man ihn benutzt.
 */
import { counterpart } from '@eigen/words/paths';

for (const type of ['pointerdown', 'focusin', 'click'])
	document.addEventListener(
		type,
		(event) => {
			const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[data-language]') : null;
			if (link) link.href = counterpart(location.pathname.replace(/(.)\/$/, '$1') + location.search + location.hash);
		},
		true,
	);
