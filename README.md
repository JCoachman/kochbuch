# Kochbuch und Einkaufszettel

Rezept-App fürs Handy mit Portionsregler, Timern und gemeinsamem Einkaufszettel. Statische Web-App, Daten in Supabase.

## Online stellen
GitHub Pages: *Settings → Pages → Deploy from a branch → main / (root)*.
Cloudflare Pages oder Netlify: Repo verbinden, kein Build-Befehl, Ausgabeordner ist das Hauptverzeichnis.

## Aufs Handy
iPhone: in Safari öffnen → Teilen → *Zum Home-Bildschirm*. Android: in Chrome öffnen → Menü → *App installieren*.

## Konten
Konten legt nur der Verwalter im Supabase-Dashboard an (*Authentication → Users → Add user*) und ordnet sie dort einem Haushalt zu (Tabelle `members`).
Alle Mitglieder sehen alle Rezepte, ändern nur die ihres Haushalts. Den Einkaufszettel sieht nur der eigene Haushalt.

Rezepte gehören nicht ins Repo, sondern in die Datenbank (Import unter *Neu*).
