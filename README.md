# Wochentisch

Eine statische Web-App zum Planen der Mahlzeiten für die Woche. Die App bietet Wochenplanung, eine eigene Gerichtesammlung und einen Einkaufszettel. Sie ist für eine geschlossene Testphase mit ausgewählten Nutzer:innen vorgesehen.

Die abgestimmte UI-Gestaltung und die Prüfliste für weitere Screens stehen im [UI-Styleguide](STYLEGUIDE.md).
Screenshots aller sieben Screens in Hell/Dunkel und eine lokal nutzbare interaktive Vorschau liegen im [UI-Referenzpaket vom 14.11.2026](docs/ui-reference/2026-11-14/README.md).
Für Desktop ist die **Wochenliste mit Gerichtsvorschau** ausgewählt: [verbindliche Desktop-Referenz mit Vorschau und Screenshots](docs/ui-reference/2026-11-14-desktop/README.md). Der [frühere Variantenvergleich](docs/ui-reference/2026-11-14-desktop-drafts/README.md) bleibt zur Nachvollziehbarkeit erhalten.

Die App setzt diese Gestaltung mit fester mobiler Navigation, Desktop-Tagesvorschau, Gerichtsgalerie und einem Rezeptformular mit aufklappbaren Abschnitten um. Der Zeitraum bleibt bei sieben Tagen ab heute. Alle bisherigen Planungs-, Import- und Synchronisierungsfunktionen nutzen weiterhin dasselbe Datenmodell. Prüfungen und bekannte Grenzen stehen im [UI-Testbericht](tests/UI-TESTREPORT.md).

## Lokal starten

Im Projektverzeichnis einen lokalen HTTP-Server starten, zum Beispiel:

```sh
python3 -m http.server 8000
```

Anschließend <http://localhost:8000> im Browser öffnen.

## Anmeldung und Daten

Die Anmeldung erfolgt über Supabase Auth. Nutzerkonten werden für die geschlossene Testphase manuell angelegt; öffentliche Registrierungen sind nicht vorgesehen. Gerichte, Wochenpläne und Einkaufszettel werden in Supabase gespeichert und innerhalb eines Haushalts synchronisiert. Der Browser speichert zusätzlich einen lokalen Zustand und ein Backup.

`supabase-config.js` enthält die Supabase-Projekt-URL und den öffentlichen Publishable Key, den die Browser-App benötigt. Diese Werte sind öffentlich. Bei einem Projektwechsel muss der neue Supabase-Host auch im `connect-src` der Content Security Policy in `index.html` stehen. Einen Supabase Secret Key oder `service_role`-Key niemals in die Website oder ins Repository eintragen.

Die SQL-Dateien unter `supabase/migrations/` dokumentieren die Einrichtung und Änderungen des Supabase-Datenbankschemas. Sie werden nicht als Teil des GitHub-Pages-Deployments ausgeführt.

Bei einer Neueinrichtung führe die SQL-Migrationen unter `supabase/migrations/` einmal in Zeitstempelreihenfolge im Supabase SQL Editor aus. Dazu gehören die Spalte für fixierte Gerichte (`20261022090000_pinned_meals.sql`), der gespeicherte Resteabend-Status (`20261022110000_rest_days.sql`), die haushaltsweit synchronisierten Einkaufszettel-Mengen (`20261023120000_shopping_quantities.sql`), ausgeblendete Einträge auf dem Einkaufszettel (`20261024191810_household_realtime_and_quantity_merge.sql`) und ausgeblendete Einkaufszettel-Artikel (`20261024213131_shopping_hidden_items.sql`) sowie der Kochassistent samt Katalogverwaltung (`20261103175353_recipe_cooking_catalog.sql`, `20261103175442_index_dishes_catalog_source_id.sql`, `20261103183928_create_catalog_dish_v1.sql`). Die Realtime-Veröffentlichung samt Mengen-Merge ist bereits auf dem verbundenen Supabase-Projekt angewendet; bei einer neuen Instanz muss sie nach den vorherigen Migrationen ausgeführt werden. Die Rezeptmigration ergänzt den vorhandenen Katalog einmalig und erhält alte Gerichtsdaten. `20261106161742_harden_household_access_and_sync.sql` schränkt die Datenbankrechte ein und ergänzt den lesenden Haushaltsabgleich.

Für den Einkaufsverlauf vor dem App-Update `20261110201227_shopping_history.sql` anwenden. Er erfasst manuelle Ergänzungen ab diesem Zeitpunkt.
Für das Protokollieren von Leervorgängen im Haushaltsverlauf vor dem App-Update auch `20261125204127_shopping_clear_history.sql` anwenden.

## Offline-Start und Haushalts-Sync

Wochentisch enthält ein Web-App-Manifest, Icons für den Home-Bildschirm und einen Service Worker für den Offline-Start. Öffne die App nach der Veröffentlichung einmal mit Internetverbindung und melde dich an. Danach stehen Wochenplan, eigene Gerichte und Einkaufsliste offline zur Verfügung. Der Standardkatalog wird beim ersten Onlineabruf lokal zwischengespeichert; offline übernommene Gerichte werden mit stabiler lokaler ID vorgemerkt und beim nächsten Abgleich synchronisiert.

App-Zustand, letzter Cloud-Stand, ausstehende Anfragen, Katalog und ungelöste Konflikte liegen in IndexedDB. Der lokale App-Zustand ist nach Konto getrennt. Die neue Synchronisierung verwendet einen eigenen lokalen Speicher; Daten aus älteren Entwicklungsversionen werden nicht übernommen. Änderungen werden beim Wiederherstellen der Verbindung sowie beim Öffnen oder Zurückkehren zur App abgeglichen. Supabase führt den Drei-Wege-Abgleich aus und gibt Konflikte zur Entscheidung zurück; Requests werden bei Verbindungsabbrüchen mit derselben ID wiederholt. In der installierten iPhone-PWA startet ein Ziehen nach unten an beliebiger Stelle den Abgleich und lädt die App danach neu, sofern die Seite bereits ganz oben steht. Anmeldung, Haushaltseinladungen und Beitritt benötigen weiterhin Internet. Ein Abgleich bei geschlossener App wird nicht zugesichert. Ein bereitgestelltes App-Update erscheint als Hinweis und wird erst nach Antippen aktiviert. Bei jeder Veröffentlichung mit Änderungen am App-Shell-Cache muss die Versionsnummer in `service-worker.js` erhöht werden. Der Schnittstellenvertrag steht in `supabase/SYNC-CONTRACT.md`.

Zutaten werden über den gepflegten Katalog in `ingredient-catalog.js` verglichen. Echte Synonyme wie `Möhre`/`Karotte` werden vereinheitlicht; konkrete Fleischzuschnitte, Reis- und Käsesorten bleiben erhalten. Der separate Vorratsabgleich berücksichtigt eng passende Formen wie `Lachs`/`Lachsfilet` sowie ausdrücklich hinterlegte Oberbegriffe: `Käse` trifft `Parmesan` und `Mozzarella`, die beiden Sorten treffen sich aber nicht gegenseitig. Planung, Hinweise auf ungenutzte Vorräte und automatisches Abhaken verwenden denselben Vergleich. Unbekannte eigene Zutaten werden nur bei gleichem Namen zugeordnet. Details und Grenzen stehen in [ZUTATENABGLEICH.md](ZUTATENABGLEICH.md).

Beim Laden bestehender Rezepte werden die konkreten Zutaten aus dem vollständigen Rezept abgeleitet, auch für Katalogvorschauen und Offline-Katalogdaten. Ohne vollständiges Rezept bleiben frühere allgemeine Namen erhalten; verlorene Sorten werden nicht geraten. Einkaufsstatus und Mengen werden weiterhin unter ihren konkreten Namen gespeichert; neu getrennte Zutaten können deshalb wieder offen erscheinen. Dafür ist keine Datenbankmigration nötig. Historische SQL-Seeds können noch die frühere, gröbere Zutatenprojektion enthalten; die App verwendet vorrangig die vollständigen Rezeptzutaten.

## Veröffentlichung mit GitHub Pages

Die Website besteht aus statischen Dateien und benötigt keinen Build-Schritt:

1. Im Repository **Settings → Pages** öffnen.
2. Unter **Build and deployment** die Quelle **Deploy from a branch** wählen.
3. Den vorgesehenen Veröffentlichungsbranch und den Ordner `/(root)` auswählen.

Änderungen am ausgewählten Branch werden anschließend von GitHub Pages veröffentlicht. Mit GitHub Free muss das Repository für GitHub Pages öffentlich sein. GitHub Pages unterstützt auch eine eigene Domain; die Domain registriert und bezahlt man separat.

## Lokaler Screenshot-Import

Beim Anlegen sowie in den Importbereichen für Zutaten, Zubereitung und Nährwerte
können bis zu fünf Fotos oder Screenshots ausgewählt werden. Unterstützt werden PNG, JPEG
und WebP mit höchstens 25 MB und 50 Megapixeln je Datei. Für die Erkennung werden große Bilder lokal auf maximal acht Megapixel verkleinert. Für Handschrift kann auf unterstützten iPhones der per Live Text aus Fotos kopierte Text direkt im Fotoimport eingefügt werden. Mengen und Einheiten bitte prüfen. Der erkannte Text wird
vor dem vorhandenen Rezeptparser zur Korrektur angezeigt. Bilder und Quelltext
werden weder hochgeladen noch mit dem Rezept gespeichert.

Die deutsche Texterkennung verwendet Tesseract.js 7.0.0 auf dem Gerät. Ihre
Dateien (rund 12,14 MiB) werden bei der ersten Erkennung ausschließlich vom
App-Ursprung geladen und separat zwischengespeichert. Danach funktioniert die
Erkennung offline, solange alle Dateien im Browsercache vorhanden sind. Die
normalen Synchronisierungsfunktionen der App bleiben unverändert; es gibt keine
neue externe API und keine OCR-Nutzungsgebühren.

Versionen, Herkunft und Lizenzen: [OCR-Dateien](vendor/ocr-7.0.0/README.md).
Getestete Umgebungen und bekannte Erkennungsfehler:
[OCR-Testbericht](tests/OCR-TESTREPORT.md).

## Backrezepte

Die Migration `20261107203423_baking_recipe_type.sql` vor der Veröffentlichung der zugehörigen App-Version auf die Datenbank anwenden. Sie ergänzt die Rezeptart für Haushalts- und Katalogrezepte und fügt zehn Backrezepte zum Standardkatalog hinzu. Bereits vorhandene Rezepte bleiben Gerichte. Backrezepte erscheinen erst nach Übernahme in die eigene Sammlung im Wochenplan und werden beim Mischen erhalten.

## Weitere Alltagsgerichte

`supabase/catalog-weeknight-recipes.json` enthält 13 zusätzliche Gerichte mit Rezeptmengen für zwei Portionen, Zubereitung, Dauer, Hauptkategorie und geschätzten Nährwerten pro Portion. „Kathriki“ wurde als Kritharaki (griechische Reisnudeln aus Weizen) interpretiert; beim Iglo Schlemmer-Filet ist Bordelaise mit 380 g für zwei Portionen angenommen. Die konkrete Packungsanleitung hat Vorrang. Die Nährwerte variieren mit Produkt und Portionsgröße.

`python3 supabase/build-weeknight-catalog.py` erzeugt daraus `supabase/catalog-weeknight-additions.sql`. Dieses Datenskript nach den vorhandenen Katalogmigrationen im Supabase SQL Editor ausführen. Es überspringt bereits vorhandene Namen und erhält bestehende Katalogeinträge und Haushaltskopien. Buchweizen-Eintopf ist bereits vollständig vorhanden und wird nicht erneut angelegt. Die zusätzlichen Einträge werden nicht durch das ältere `catalog_additions.sql` erzeugt.

Die zugehörigen KI-generierten JPEGs liegen einschließlich kleiner Vorschaubilder in `images/recipes/`; die App ordnet sie über ihre normalisierten Gerichtsnamen zu. Herkunft und vollständige Bildprompts stehen in `images/recipes/weeknight-image-prompts.json`. Datenskript und statische Bilddateien müssen für eine neue Instanz beide bereitgestellt werden.

## Haushaltsportionen und Kochen für mehrere Tage

Unter **Profil & Haushalt** lassen sich Erwachsene, Kinder und die Portionen je
Kind speichern (Standard: 0,5). Im Dialog **Planen → 7 Tage mischen** wählst du
„Nur für mich“, „Unser Haushalt“ oder eine eigene Portionszahl und 1–7 Tage pro
Gericht. „Doppelte Haushaltsmenge“ ist eine Schnellwahl für Besuch. Die Angaben
werden als Vorgabe für neue Einträge gespeichert; bestehende Kochmengen ändern
sich bei einer neuen Haushaltsgröße nicht.

Ein Kochblock besteht aus dem Kochtag und seinen verknüpften Restetagen. Über
**Kochmenge anpassen** am geplanten Gericht lassen sich Portionen und Dauer
ändern. Beim vollständigen Neumischen werden eigenständige Restemarkierungen
im ausgewählten Zeitraum ersetzt; verknüpfte Restetage beibehaltener Kochblöcke
bleiben geschützt. Verlängern verschiebt belegte Folgetage einschließlich ihrer Kochblöcke,
auch über die sichtbare Woche hinaus. Muss dabei ein anderes fixiertes Gericht
verschoben werden, bleibt der Plan unverändert. Ein ausdrücklich ausgewählter
Kochblock lässt sich mitsamt seiner Fixierung verschieben. Restetage öffnen das
zugehörige Rezept und können einzeln entfernt werden.

Die Einkaufsliste verwendet `Zutatenmenge × Gesamtportionen / Basis-Portionen`.
2,5 Portionen für zwei Tage ergeben 5 Kochportionen; 200 g für zwei Rezeptportionen
werden zu 500 g. Restetage erzeugen keinen weiteren Einkaufsbedarf. g/kg und
ml/l werden zusammengefasst; andere Einheiten bleiben separat. Angaben ohne
berechenbare Menge bleiben sichtbar. Die Mengenanzeige lässt sich aufklappen,
pro Einkaufswoche korrigieren und auf den berechneten Bedarf zurücksetzen.

**Vor Veröffentlichung des Clients** die Migration
`supabase/migrations/20261115095535_household_cooking_portions.sql` anwenden.
Sie ergänzt die v3-RPCs und schützt gespeicherte Kochblöcke vor Änderungen durch
ältere Clients. Die Migration wurde lokal und anschließend auf der verbundenen Datenbank mit
zurückgerollten synthetischen Daten geprüft. Sie ist dort seit dem 15. November
2026 als `20261115140525_household_cooking_portions` angewendet. Bei weiteren
Instanzen wird sie nicht durch GitHub Pages ausgeführt. Prüfungen und Grenzen stehen in
[Tests zu Haushaltsportionen](tests/COOKING-PORTIONS-TESTREPORT.md).

Für Probegerichte im Wochenplan die Migration
[`20261118120000_trial_dishes.sql`](supabase/migrations/20261118120000_trial_dishes.sql)
vor der zugehörigen PWA-Version anwenden. Im verbundenen Supabase-Projekt ist
sie als `20261118213658_trial_dishes` eingespielt. Ältere PWA-Versionen können
synchronisierte Probegerichte bis zum App-Update in der Rezeptsammlung anzeigen.

## Einkaufsmodus

Unter **Einkaufszettel → Einkauf starten** einen Markt wählen. Bei einem aktiven Einkauf erscheint für den Haushalt eine Einladung zum Beitreten. Die Liste verwendet die sieben Tage ab dem Startdatum der gewählten Ansicht. „Beenden“ schließt den Einkauf für alle. Offene Artikel bleiben stehen. Der Zurück-Pfeil verlässt nur die Ansicht.

- Kurzes Tippen hakt ab. Mehrere Häkchen lassen sich fünf Sekunden lang zusammen zurücknehmen. Unter „Erledigt“ können Artikel einzeln zurückgeholt werden.
- Längeres Drücken oder **••• → Artikel bearbeiten** öffnet die Artikeloptionen. Ein anderer Bereich gilt nur für den gewählten Markt im Haushalt. „Standard verwenden“ entfernt die Zuordnung.
- Unter **•••** lassen sich Filiale, Lernen, Reihenfolge und Artikelzuordnungen verwalten. Neue Märkte starten mit einer anpassbaren Vorlage. Der aktuelle Laufweg bleibt während des Einkaufs stabil. Zurücksetzen löscht die gelernte Reihenfolge und Positionssperren, eigene Bereiche und Zuordnungen bleiben bestehen.
- Für Lernen zählt nur ein abgeschlossener Einzeleinkauf mit unveränderten Markteinstellungen. Beitreten oder das serverseitige Eintreffen eines weiteren Abhakenden während der Sitzung sperrt das Lernen. Hinzufügen allein zählt nicht. Es werden höchstens zwölf Bereichsfolgen pro Markt gespeichert. Abstände bis zwölf Sekunden gelten als gemeinsame Gruppe. Wiederbesuchte Bereiche werden ausgelassen. Benachbarte Bereiche tauschen bei mindestens fünf vergleichbaren Beobachtungen und mindestens 80 Prozent Zustimmung. Manuell verschobene Bereiche bleiben gesperrt.
- Der lokale Cache ist nach Konto und Haushalt getrennt. Offline gestartete Einkäufe sind lokal und lernen nicht. Die Liste selbst nutzt weiterhin den normalen Offline-Abgleich. Zum Beitreten, Speichern von Markteinstellungen und Beenden einer gemeinsamen Sitzung wird eine Verbindung benötigt.

Vor dem Ausliefern auf einer neuen Instanz `supabase/migrations/20261220122724_shopping_trips.sql` nach den bestehenden Migrationen ausführen. Die Tabellen `shopping_stores`, `shopping_store_items` und `shopping_sessions` sind haushaltsbezogen. Nur `shopping_trip_v1` schreibt Marktdaten. Änderungen der Artikelzuordnung erhöhen die Marktversion und lösen darüber den erneuten Abruf aus.

Die Routenlogik lässt sich mit `node --test tests/shopping-route.test.cjs` prüfen. Der isolierte Datenbanktest `node tests/shopping-trip-postgres.mjs` verwendet `@electric-sql/pglite` und benötigt keine Zugangsdaten.
