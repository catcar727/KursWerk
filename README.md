# KursWerk <sub>v1.3</sub>

Aktien, ETFs und Kryptowährungen in wenigen Sekunden verstehen: Trend (Bullen- oder Bärenmarkt), Bewertung („Günstig oder teuer“), Quartalszahlen, Analysten, Kursziel und News – mit KI-Auswertung über Claude oder ChatGPT.

## Download

Die aktuelle Windows-Version liegt unter **[Releases](../../releases/latest)**: `KursWerk-Setup-1.3.exe` herunterladen und starten. Die App sucht bei jedem Start hier nach Updates.

Windows warnt beim ersten Start vor einem „unbekannten Herausgeber“, weil die App nicht signiert ist: **Weitere Informationen → Trotzdem ausführen**.

## Datenquellen (kostenlose Schlüssel)

| Dienst | Wofür | Schlüssel holen |
| --- | --- | --- |
| Finnhub | Kurs, Kennzahlen, Analysten, News | https://finnhub.io/register |
| Twelve Data | Kursverlauf, Suche | https://twelvedata.com/pricing |
| Alpha Vantage | Quartalszahlen, Kursziel, Stimmung | https://www.alphavantage.co/support/#api-key |
| CoinGecko | Kryptowährungen (optional) | https://www.coingecko.com/en/api/pricing |

Die Schlüssel werden in der App unter **Einstellungen → Datenquellen** eingetragen und bleiben nur auf dem jeweiligen Rechner. Ohne Schlüssel läuft die App im Demo-Modus.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `src/app.jsx` | Oberfläche (React 18, Tailwind CSS 4, Lucide) |
| `src/data.js` | Datenschicht: Abfragen, Fallback zwischen den Quellen, Zwischenspeicher |
| `src/demo.js` | Demo-Daten |
| `build.py` | Baut `dist/kurswerk-<Version>.html` (eine Datei, alles eingebettet) |
| `win/` | Windows-App: Electron-Hülle, Update-Abruf, Installer (NSIS) |
| `build-win.sh` | Baut `win/release/KursWerk-Setup-<Version>.exe` |

## Bauen

```bash
npm ci
python3 build.py          # Web-Version → dist/
./build-win.sh            # Windows-Installer → win/release/
```

## Neue Version veröffentlichen

1. `APP_VERSION` in `src/app.jsx`, `version` in `win/package.json` und `VER`/`OutFile`/`VIProductVersion` in `win/installer.nsi` erhöhen.
2. `./build-win.sh` ausführen.
3. Release mit Tag `v<Version>` (z. B. `v1.4`) anlegen und die Setup-Datei anhängen. Die installierten Apps bieten das Update beim nächsten Start an.

Keine Anlageberatung. Die Einschätzungen sind vereinfachte, regelbasierte Auswertungen öffentlicher Daten.
