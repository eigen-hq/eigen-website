/**
 * Text löst sich von links nach rechts aus Zufallszeichen in den echten Text auf (nur Monospace,
 * dort bleibt die Breite gleich). Der echte Text steht für Screenreader im aria-label.
 */
const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789{}[]<>/_-.:';

export function scramble(el: HTMLElement, duration = 700) {
	const text = el.dataset.text ?? el.textContent ?? '';
	el.dataset.text = text;
	if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', text);
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	const start = performance.now();
	const tick = (t: number) => {
		const p = Math.min(1, (t - start) / duration);
		el.textContent = [...text]
			.map((c, i) => (c === ' ' || c === ',' || p * text.length > i ? c : CHARS[(Math.random() * CHARS.length) | 0]))
			.join('');
		if (p < 1) requestAnimationFrame(tick);
	};
	requestAnimationFrame(tick);
}
