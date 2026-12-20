# Suchbegriffe der Website

Wonach Firmen suchen, die Eigen brauchen, und welche Seite darauf antwortet. Grundlage: Google-Vorschläge
(Deutsch, Deutschland) im Dezember 2026, also echte Suchen, aber ohne Suchvolumen. Mit der Search Console
nachschärfen, sobald dort Daten liegen.

Botschaft: Eigen ist die IT-Abteilung kleiner Unternehmen (5 bis 15 Personen, Arbeit ganz digital) als
Produkt, von Ende zu Ende. Niemand muss dafür eingestellt werden, kein Systemhaus beauftragt. Das Produkt
ist die Lösung, nicht ein Dienstleister: darum kein „wir übernehmen“. Eigen Platform ist dabei die ganze IT
(Konten, Zugänge, Mailserver, Backups, Updates, Apps aus dem Katalog), nicht nur App-Hosting.

## Regeln für Texte

- Gesucht wird **„kleine Unternehmen“**, nicht „kleine Firmen“ oder „KMU“. In Titeln und Beschreibungen darum „Unternehmen“; im Fließtext darf es wechseln.
- **„IT-Abteilung ersetzen“ sucht niemand** (keine Vorschläge). Gesucht wird „ohne IT-Abteilung“, „IT-Abteilung auslagern“, „externe IT-Abteilung“. „Ohne IT-Abteilung“ passt zu Eigen und steht darum vorn. Unter „externe IT“ schlägt Google Dienstleister, Abteilung und Betreuung vor; „externe IT-Abteilung“ passt davon am besten (Produkt, FAQ), bei „IT-Betreuung“ und „IT-Dienstleister“ suchen die meisten einen Anbieter vor Ort.
- **„Eigene IT“ sucht niemand** (Vorschläge nur zu Italienisch und iTunes). Es bleibt Botschaft (Unterzeile auf Produkt, Über uns), kein Suchbegriff.
- **Microsoft und Google nicht als Konkurrenz nennen**, solange Eigen das nicht ehrlich einlösen kann. Suchen nach „Microsoft 365 Alternative“ und Co. sind stark, bleiben aber vorerst liegen (siehe unten).
- **Keine Seiten nur für Suchbegriffe** und keine KI-Massentexte: Google wertet dünne oder austauschbare Seiten ab. Begriffe kommen in echte Texte, die ohnehin auf der Seite stehen.
- **„E-Mail mit eigener Domain“** und **„Firmen-E-Mail-Adresse erstellen (kostenlos)“** gehören zu den häufigsten konkreten Suchen. Das ist der Einstieg über den kostenlosen Plan.
- Keine Rechtsbegriffe als Versprechen („DSGVO-konform“), solange das nicht geprüft ist. Stattdessen Fakten: „gehostet in Deutschland“, „Daten nach deutschem Recht“, „Open Source“.
- Kein Begriff mehr als einmal pro Titel, keine Listen aus Suchwörtern. Ein Titel bleibt ein Satz.
- Titel höchstens etwa 60 Zeichen, Beschreibung höchstens etwa 155, sonst schneidet Google ab.
- Titel nach dem Muster **Kategorie für Zielgruppe**, wie andere Produkt-Firmen („Die souveräne Cloud für Unternehmen“, STACKIT; „Buchhaltungssoftware für Selbstständige“, Lexware Office; „End-to-end IT Management Software“, Rippling). Subjekt ist das Produkt, nicht „wir“; keine Werbe-Adjektive ohne Kategorie („automatisiert“, „von selbst“).

## Begriffe nach Thema

| Thema | Suchphrasen (Auswahl, aus Google-Vorschlägen) | Seite |
|---|---|---|
| IT für kleine Unternehmen | IT für kleine Unternehmen, IT-Lösungen für kleine Unternehmen, IT-Betreuung für kleine Unternehmen (Kosten), IT-Dienstleister für kleine Unternehmen, IT-Support für kleine Unternehmen, Cloud für kleine Unternehmen | Start, Produkt |
| Ohne IT-Abteilung | IT-Abteilung auslagern, externe IT-Abteilung, externe IT-Betreuung, externe IT-Dienstleister, interne IT-Abteilung, IT-Outsourcing Anbieter, Managed IT Services | Start, Produkt |
| Alternativen zu Microsoft und Google (vorerst nicht) | Microsoft 365 Alternative (Europa, Open Source), Office 365 Alternative Deutschland, Google Workspace Alternative Europa, Teams Alternative (Open Source, self hosted), Slack Alternative, Dropbox Alternative Deutschland, weg von Microsoft 365, Nextcloud Alternative | später, wenn Workspace so weit ist |
| Mail mit eigener Domain | E-Mail mit eigener Domain (erstellen, kostenlos), E-Mail-Adresse mit eigener Domain, Firmen-E-Mail-Adresse erstellen (kostenlos), E-Mail-Hosting mit eigener Domain, eigener Mailserver mit Domain | Produkt, Preise |
| Kosten | IT-Kosten pro Mitarbeiter, IT-Betreuung Kosten, kostenlos | Preise, FAQ |
| Souveränität und Datenhoheit | digitale Souveränität (Deutschland, Europa), souveräne Cloud Deutschland, deutsche Cloud-Anbieter, DSGVO-konforme Cloud, Datenhoheit, europäische Alternative zu Microsoft Office | Über uns, Produkt (Compliance) |
| Workspace (Office und Cloud) | Cloud-Speicher für (kleine) Unternehmen, Cloud-Lösung für kleine Unternehmen, Cloud für Unternehmen Deutschland, Workspace für Unternehmen, Office Open Source, Kollaborationsplattform Open Source | Produkt (Workspace), FAQ |
| Selbst hosten | selbst hosten, Nextcloud selbst hosten, Mailserver selbst hosten, eigene Cloud einrichten, self hosting apps | Produkt (zweitrangig: gehostet zuerst) |
| Apps betreiben (Entwickler) | Heroku Alternative (Europe, self hosted, Open Source), Vercel Alternative Deutschland, Docker Hosting Deutschland, Coolify Alternative, Git-Push Deploy | Developer-Seite, Produkt (Platform) |

Nicht verfolgen: „IT-Abteilung“ allein (Jobs, Gehälter, Unis), „Workspace“ allein (Google, Coworking), „PaaS“ (kaum deutsche Suchen), „Groupware“ (Unis), „Modern Workplace“ (Microsoft-Jobs).

## Was wo steht (src/data/pages.ts)

| Seite | Titel | Trägt die Begriffe |
|---|---|---|
| Start | Eigen – Die komplette IT-Plattform für kleine Unternehmen | IT für kleine Unternehmen, komplette IT-Plattform, IT-Lösungen für kleine Unternehmen, ersetzt die IT-Abteilung, ohne zusätzliches Personal, Mail mit eigener Domain, Backups und Updates, Open Source |
| Produkt | Produkt: die ganze IT an einem Ort – Eigen | Konten, Zugänge, Mailserver, Backups, Updates, Apps, Mail mit eigener Domain, externe IT-Abteilung; Workspace: Cloud-Speicher, Office, Chat und Calls (Kapiteltext, App-Reihe, strukturierte Daten) |
| Preise | Preise: kostenlos starten, ab 8 € pro Person – Eigen | kostenlos, E-Mail-Adresse, eigene Domain, Kosten pro Person |
| FAQ | FAQ: Fragen zu IT, Daten und Kosten – Eigen | IT-Dienstleister, externe IT-Abteilung, Mail mit eigener Domain, Outlook, Daten in Deutschland, selbst hosten, Kosten, Kündigung |
| Über uns | Über uns: digitale Souveränität aus Berlin – Eigen | digitale Souveränität, eigene IT statt gemieteter, Berlin |
| Rechtliches | unverändert | Impressum, Datenschutz, AGB, AVV |

„Office“, „Cloud“ und „Workspace“ allein sind für eine neue Domain nicht erreichbar (Microsoft, Google, Logins und Downloads). Die App-Namen (Cloud, Writer, Slider, Reader, Sender) sucht niemand: darum steht neben jedem Namen die Kategorie. Eine eigene Seite für Workspace erst, wenn die Search Console Nachfrage zeigt oder Workspace einen eigenen Menüpunkt bekommt.

## Noch offen

- **Außerhalb der Website:** GitHub-README und Topics von eigen-office (Name besser eigen-workspace), Einträge in awesome-selfhosted, OpenAlternative und AlternativeTo (dort steht Eigen automatisch als Alternative zu Microsoft und Google), Launch auf Product Hunt, Hacker News und r/selfhosted, deutsche Tech-Presse. Links von außen sind für eine neue Domain der größte Hebel.
- **Hilfeseiten** zum Start (Outlook, iPhone-Kalender, Domain verbinden) und ein öffentliches Changelog: echte Inhalte, die konkrete Suchen treffen.
- **Sichtbarer Text:** Titel und Beschreibung allein reichen nicht weit. Die Phrasen gehören auch in Überschriften und Sätze der Seiten, natürlich formuliert.
- **Developer-Seite** (apps/developers): Begriffe aus „Apps betreiben“ dort einsetzen.
- **Search Console:** Nach ein paar Wochen prüfen, für welche Suchen die Seiten tatsächlich erscheinen, und diese Liste anpassen.
