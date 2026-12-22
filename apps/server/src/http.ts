/** Was alle Teile der API brauchen: Antworten, Eingaben, Begrenzung, Schlüssel vergleichen. */
export const json = (status: number, body: unknown, headers?: Record<string, string>) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
	});

const emailPattern = /^[^\s@<>()",;:\\]{1,64}@[^\s@<>()",;:\\]+\.[a-z]{2,}$/i;
export const validEmail = (value: unknown): value is string =>
	typeof value === 'string' && value.length <= 254 && emailPattern.test(value);

// ---------- Begrenzung je Absender ----------

const hits = new Map<string, number[]>();

/** true, wenn `key` in `windowMs` schon `max` Mal kam. Im Speicher: reicht für einen Server. */
export function limited(key: string, max: number, windowMs: number) {
	const now = Date.now();
	const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
	if (recent.length >= max) {
		hits.set(key, recent);
		return true;
	}
	recent.push(now);
	hits.set(key, recent);
	return false;
}

// IP- und Mail-Adressen höchstens 24 Stunden im Speicher (steht so im Datenschutz): Zeiten
// älter als ein Tag fallen alle zehn Minuten heraus, leere Einträge ganz.
setInterval(() => {
	const now = Date.now();
	for (const [key, times] of hits) {
		const recent = times.filter((t) => now - t < 24 * 3600_000);
		if (recent.length) hits.set(key, recent);
		else hits.delete(key);
	}
}, 10 * 60_000).unref();

export async function body(req: Request, maxBytes: number): Promise<Record<string, unknown> | null> {
	if (!(req.headers.get('Content-Type') ?? '').includes('application/json')) return null;
	const text = await req.text();
	if (text.length > maxBytes) return null;
	try {
		const value = JSON.parse(text);
		return value && typeof value === 'object' ? value : null;
	} catch {
		return null;
	}
}

export const minutes = (n: number) => n * 60_000;

export const bearer = (req: Request) => (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');

/** Gleich, ohne über die Dauer zu verraten, wie weit. */
export function sameSecret(given: string, secret: string) {
	const a = new TextEncoder().encode(given);
	const b = new TextEncoder().encode(secret);
	let diff = a.length ^ b.length;
	for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i]!;
	return diff === 0;
}
