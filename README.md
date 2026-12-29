# Flo's Kitchen

Rezepte, Kochmodus, Wochenplan, Einkaufsliste und Nährwert-Tracker mit Barcode-Scanner.
Statische Seite für GitHub Pages, Daten in Supabase (Tabelle `kitchen_docs`, nur mit Login).
Produktdaten: [Open Food Facts](https://world.openfoodfacts.org) (Open Database License).

Veröffentlicht wird der Zweig `gh-pages`. Nach Änderungen an `main` also: `git push origin main main:gh-pages`

- `data.js` Zutaten und Rezepte
- `store.js` Speicher, offline zuerst, Abgleich mit Supabase
- `food.js` Barcode-Scanner, Produktsuche, Mengen-Dialog
- `app.js` Ansichten, Kochmodus, Bedienung
- `sw.js` Offline-Betrieb. Nach jeder Änderung an Bildern oder Bibliotheken `CACHE` hochzählen.
