/**
 * Kontakt (Über uns → Kontakt, pages/Kontakt.astro, scripts/contact*.ts).
 *
 * Für Anfragen (Umstieg, Angebot, Partnerschaft, Presse) und Hilfe mit einem bestehenden Konto;
 * ein eigenes Support-Kapitel gibt es nicht. Hilfe bei selbst betriebenen Installationen läuft
 * über GitHub (Hinweis unter Produkt, Open Source).
 *
 * Aufgebaut wie ein Sprachmodus: Man erzählt einfach, die Seite schreibt live mit, fasst Schritt
 * für Schritt zusammen und beantwortet Fragen, die schon in der FAQ stehen (nur deren Wortlaut,
 * nichts Ausgedachtes). Kein Agent, der zurückredet: Am Ende steht die Zusammenfassung als
 * Nachricht in der Box, man liest sie, ändert sie bei Bedarf und schickt sie selbst ab.
 *
 * Noch kein Backend. Solange `sendUrl` fehlt, öffnet „Senden“ das Mailprogramm mit der fertigen
 * Nachricht (deckt die Datenschutzerklärung unter „Kontakt per E-Mail“ schon ab). Solange
 * `liveUrl` fehlt, ist Sprechen eine Demo, lokal und live gleich (mit Hinweis „Demo“): Der Text
 * folgt einem festen Beispiel und läuft nur weiter, während man spricht; er gibt nicht wieder,
 * was man wirklich sagt (scripts/contact-demo.ts). Das Mikro misst dabei nur den Pegel im
 * Browser, es wird nichts aufgenommen oder verschickt.
 *
 * Mitschrift und Zusammenfassung nur auf eigenem Server (Spracherkennung und Sprachmodell bei
 * uns in Deutschland), nie über die Spracherkennung des Browsers: Chrome und Safari schicken die
 * Aufnahme dafür an Google bzw. Apple, die Website verspricht aber, nichts an Dritte zu geben.
 * Bevor `sendUrl` oder `liveUrl` gesetzt werden: Datenschutzerklärung (Rechtliches) um Formular,
 * Sprachaufnahme und Zusammenfassung ergänzen.
 */

/**
 * Worum es geht: Knöpfe unter der Überschrift, eins wählbar, freiwillig. Geht mit der Nachricht
 * raus (Betreff im Mailprogramm, `topic` beim Senden). Übliche Einteilung auf Kontaktseiten:
 * Vertrieb, Support, Partner, Presse, Rest. Links mit data-contact-topic="<id>" wählen vor.
 */
export const contactTopics = [
	{ id: 'umstieg', label: 'Umstieg' },
	{ id: 'angebot', label: 'Angebot' },
	{ id: 'konto', label: 'Hilfe zum Konto' },
	{ id: 'partner', label: 'Partner werden' },
	{ id: 'presse', label: 'Presse' },
	{ id: 'sonstiges', label: 'Sonstiges' },
] as const;

/** Adresse für Anfragen. Noch nicht eingerichtet: im Impressum darum noch als offene Angabe. */
export const contactEmail = 'kontakt@eigen-platform.com';

/** POST JSON { email, message, topic? } → 2xx. null: Mailprogramm öffnen. */
export const sendUrl: string | null = null;

/**
 * WebSocket für Sprechen. Die Seite schickt zuerst `{"type":"context","points":[…],"said":"…","message":"…"}`
 * (leer bei neuem Anfang; beim Weiter-Erzählen die Zusammenfassung und Mitschrift bisher, damit
 * der Server dieselbe Zusammenfassung und Nachricht fortsetzt und `summary` wieder die ganze Liste ist), dann
 * die Aufnahme in Stücken (MediaRecorder, binär), am Ende `{"type":"end"}`. Pause hält nur die
 * Aufnahme an (es kommen keine Stücke), der Server muss dafür nichts tun. Der Server antwortet
 * mit `LiveEvent`s als JSON und zuletzt mit `{"type":"done"}`. null: Demo (lokal und live).
 */
export const liveUrl: string | null = null;

/** Was beim Sprechen ankommt. */
export type LiveEvent =
	/** Satz, an dem noch erkannt wird (ersetzt den vorigen Zwischenstand). */
	| { type: 'partial'; text: string }
	/** Fertiger Satz, wird an die Mitschrift angehängt. */
	| { type: 'final'; text: string }
	/** Zusammenfassung bisher, ganz (Punkte in Reihenfolge, neue kommen hinten dazu). */
	| { type: 'summary'; points: string[] }
	/** Antwort auf eine Frage; ohne Server nur aus der FAQ (scripts/contact-answers.ts). */
	| { type: 'answer'; question: string; answer: string; href?: string }
	/**
	 * Nachricht bisher, ausformuliert und ganz (ersetzt die vorige): flüssiger Text mit Anrede
	 * und Gruß, gern mit Aufzählung für Fragen oder Wünsche, nicht wörtlich das Gesagte. Steht
	 * nach Fertig bzw. Tippen in der Box. Ohne sie landen dort die Punkte der Zusammenfassung.
	 */
	| { type: 'message'; text: string }
	/** Hinweis an die Person, steht in der Statuszeile (z. B. dass das Demo-Beispiel zu Ende ist). */
	| { type: 'note'; text: string };

/** Längste Aufnahme in Sekunden, danach hört das Mikro von selbst auf. */
export const maxRecordSeconds = 180;
