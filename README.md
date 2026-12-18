# KursWerk <sub>v2.0</sub>

Aktien, ETFs und Kryptowährungen in wenigen Sekunden verstehen: Trend (Bullen- oder Bärenmarkt), Bewertung („Günstig oder teuer“), Quartalszahlen, Analysten, Kursziel und News – mit KI-Auswertung über Claude oder ChatGPT.

## Download

**[KursWerk-Setup-2.0.exe herunterladen](https://github.com/catcar727/KursWerk/raw/main/releases/KursWerk-Setup-2.0.exe)** und starten. Die App sucht bei jedem Start über `latest.json` in diesem Repo nach Updates.

Windows warnt beim ersten Start vor einem „unbekannten Herausgeber“, weil die App nicht signiert ist: **Weitere Informationen → Trotzdem ausführen**.

## Datenquellen (kostenlose Schlüssel)

| Dienst | Wofür | Schlüssel holen |
| --- | --- | --- |
| Finnhub | Kurs, Kennzahlen, Analysten, News | https://finnhub.io/register |
| Twelve Data | Kursverlauf, Suche | https://twelvedata.com/pricing |
| Alpha Vantage | Quartalszahlen, Kursziel, Stimmung | https://www.alphavantage.co/support/#api-key |
| CoinGecko | Kryptowährungen (optional) | https://www.coingecko.com/en/api/pricing |
| Google Gemini | KI-Einschätzung direkt in der App (optional) | https://aistudio.google.com/apikey |

Die Schlüssel werden in der App unter **Einstellungen → Datenquellen** eingetragen und bleiben nur auf dem jeweiligen Rechner. Ohne Schlüssel laufen nur Kryptowährungen (CoinGecko).

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `src/app.jsx` | Oberfläche (React 18, Tailwind CSS 4, Lucide) |
| `src/data.js` | Datenschicht: Abfragen, Fallback zwischen den Quellen, Zwischenspeicher |
| `build.py` | Baut `dist/kurswerk-<Version>.html` (eine Datei, alles eingebettet) |
| `win/` | Windows-App: Electron-Hülle, Update-Abruf, Installer (NSIS) |
| `build-win.sh` | Baut `win/release/KursWerk-Setup-<Version>.exe` |
| `releases/` | Fertige Setup-Dateien |
| `latest.json` | Neueste Version und Download-Link für den Update-Abruf |

## Bauen

```bash
npm ci
python3 build.py          # Web-Version → dist/
./build-win.sh            # Windows-Installer → win/release/
```

## Neue Version veröffentlichen

1. `APP_VERSION` und `CHANGELOG` in `src/app.jsx`, `version` in `win/package.json` und `VER`/`OutFile`/`VIProductVersion` in `win/installer.nsi` erhöhen.
2. `./build-win.sh` ausführen und die Setup-Datei nach `releases/` kopieren (muss unter 100 MB bleiben).
3. `version` und `url` in `latest.json` anpassen und pushen. Installierte Apps bieten das Update beim nächsten Start an.

## Unterstützen

KursWerk ist kostenlos. Wer sich bedanken möchte: [paypal.me/ChristianHitzler](https://paypal.me/ChristianHitzler)

## Datenschutz

Alle Daten (Schlüssel, Name, Beobachtungsliste, Einstellungen, Zwischenspeicher, Fehlerprotokoll) bleiben lokal auf dem Rechner. Kein Konto, kein Server, keine Nutzungsstatistik. Abfragen gehen direkt an die Datendienste, auf Wunsch an Google Gemini, und beim Start wird `latest.json` aus diesem Repo gelesen. Details in der App unter **Infos → Datenschutz**.

Keine Anlageberatung. Die Einschätzungen sind vereinfachte, regelbasierte Auswertungen öffentlicher Daten.
