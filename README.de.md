# n8n-nodes-werbebriefe24

Community-Node für [n8n](https://n8n.io), mit dem du über [Werbebriefe24](https://app.werbebriefe24.de) Briefe drucken und versenden lässt: als fertige PDF-Datei oder aus einer Vorlage. Dazu kommen Preis, Guthaben, Vorlagen und Briefpapier sowie ein Trigger, der startet, wenn ein Brief versendet oder angehalten wurde.

Das Paket ist ein Community-Node. Es stammt nicht von n8n. Die Oberfläche des Nodes ist englisch (Vorgabe von n8n); die Bezeichnungen unten sind deshalb die englischen. Briefe gehen nur an Empfänger in Deutschland.

English version: [README.md](README.md)

## Was der Node kann

### Zugangsdaten „Werbebriefe24 API“

| Feld | Bedeutung |
| --- | --- |
| API Key, API Secret | Legst du bei Werbebriefe24 unter „API-Zugang“ an. Das Secret wird nur einmal angezeigt. |
| Mode | **Test** (Standard): Briefe werden angelegt und geprüft, aber nicht gedruckt und nicht berechnet. **Live**: echter Versand. |
| Base URL | Standard `https://app.werbebriefe24.de/api/v1`. Nur ändern, wenn du eine andere Umgebung nutzt. `http://` ist nur für `localhost` erlaubt. |

Der Verbindungstest fragt dein Guthaben ab (`GET /balance`). Im Modus **Live** schlägt er mit „Not allowed“ fehl, solange dein Konto nicht auf Live steht.

### Node „Werbebriefe24“

| Resource | Operation | Was passiert |
| --- | --- | --- |
| Letter | Send PDF | Nimmt eine PDF-Datei aus einem Binärfeld des Eingangs und liefert sie als Brief ein (`POST /printjobs`). |
| Letter | Send From Template | Füllt eine Vorlage deines Kontos mit Anschrift und Platzhaltern (`POST /printjobs`). Die Vorlage wählst du aus einer Liste. |
| Letter | Get Many | Listet deine Briefe, auf Wunsch gefiltert nach Stand (`GET /printjobs`). |
| Price | Calculate | Nennt den Preis für Seitenzahl und Druckoptionen (`POST /price`). |
| Balance | Get | Gibt dein Guthaben in Euro zurück (`GET /balance`). |
| Template | Get Many | Listet deine Vorlagen mit Platzhaltern (`GET /templates`). |
| Stationery | Get Many | Listet deine hinterlegten Briefpapiere (`GET /stationery`). |

Hinweise zu den Brief-Operationen:

- **Send PDF:** Die Anschrift liest Werbebriefe24 aus dem Adressfenster der ersten Seite (DIN 5008, A4 hochkant, höchstens 20 MB). Ein eigenes Empfängerfeld gibt es bei PDF-Briefen nicht.
- **Send From Template:** Street, Postal Code (genau 5 Ziffern) und City sind Pflicht, dazu Last Name oder Company. Nur Empfänger in Deutschland. Weitere Werte trägst du unter **Placeholders** ein. Mit der Option **Validate Only** wird nichts gesendet; die Antwort nennt Seiten und Preis.
- **Druckoptionen:** Color (schwarz-weiß oder Farbe), Print Mode (einseitig oder beidseitig), auf Wunsch Registered Mail (Einschreiben, nur einseitig).
- **Options:** Allow Duplicate, Cost Center (höchstens 60 Zeichen), File Name, Registered Mail, Release Immediately (sofort einliefern), Send At (Versandtermin mit Zeitzone, z. B. `2026-12-01T09:00:00+01:00`), Stationery (Briefpapier).
- Der Node prüft die Angaben, bevor er etwas sendet (z. B. PLZ, Dateityp, Dateigröße).

### Trigger-Node „Werbebriefe24 Trigger“

Fragt die Auftragsliste regelmäßig ab (Polling, den Takt stellst du im Node ein).

| Event | Abfrage |
| --- | --- |
| Letter Sent | `GET /printjobs?filter=done` |
| Letter Held | `GET /printjobs?filter=hold` |

- Bereits gemeldete Briefe merkt sich der Trigger (Static Data des Workflows) und meldet sie nicht noch einmal.
- Briefe, die es beim ersten Abruf schon gab, werden nicht gemeldet.
- Im Testmodus bleiben Briefe im Stand `draft`. Der Trigger meldet deshalb nur Briefe aus dem Livemodus.
- Beim manuellen Test zeigt der Trigger den neuesten passenden Brief als Beispiel.

### Fehlermeldungen

Fehler der Schnittstelle zeigt der Node als kurze englische Meldung. Die Schnittstelle selbst antwortet auf Deutsch; ihre Meldung steht unverändert in der Beschreibung darunter.

| HTTP | Meldung im Node | Bedeutung |
| --- | --- | --- |
| 400 | The request is invalid. | Die Anfrage ist ungültig. |
| 401 | Authentication was rejected. | API Key und API Secret prüfen. |
| 402 | Your balance is too low. | Dein Guthaben reicht nicht aus. |
| 403 | Not allowed. | Konto nicht auf Live oder AV-Vertrag nicht bestätigt. |
| 404 | Not found. | Nicht gefunden. |
| 409 | This letter already exists (duplicate). | Diesen Brief gibt es schon. |
| 413 | The request is too large. | Höchstens 20 MB je Datei. |
| 422 | The letter could not be processed. | Fehlende Werte werden aufgezählt. |
| 429 | Too many requests. | Höchstens 120 Anfragen pro Minute. |
| ab 500 | Werbebriefe24 could not handle the request. | Später erneut versuchen. |

Mit „Continue On Fail“ läuft der Workflow weiter. Das betroffene Item enthält dann `error`, `description` und bei Fehlern der Schnittstelle `httpCode`.

## Installation auf einem selbst gehosteten n8n

### Variante A: als Community-Node über npm

Voraussetzung: Das Paket ist auf npm veröffentlicht (siehe unten).

1. In n8n **Einstellungen → Community Nodes → Installieren** öffnen.
2. Als Paketnamen `n8n-nodes-werbebriefe24` eintragen und bestätigen.

Im Queue-Modus oder ohne diese Oberfläche installierst du von Hand:

```bash
docker exec -it n8n sh
mkdir ~/.n8n/nodes
cd ~/.n8n/nodes
npm i n8n-nodes-werbebriefe24
```

Danach n8n neu starten.

### Variante B: lokal, ohne Veröffentlichung auf npm

Paket bauen und packen (auf deinem Rechner, Node.js 22 oder neuer):

```bash
npm ci
npm run build
npm pack
```

Das erzeugt `n8n-nodes-werbebriefe24-0.1.0.tgz`. Diese Datei auf den n8n-Server kopieren (bei Docker in den Container oder ein eingebundenes Verzeichnis) und dort installieren:

```bash
mkdir -p ~/.n8n/nodes
cd ~/.n8n/nodes
npm i /pfad/zu/n8n-nodes-werbebriefe24-0.1.0.tgz
```

Danach n8n neu starten. Bei Docker muss `~/.n8n` (im Container `/home/node/.n8n`) auf einem dauerhaften Volume liegen, sonst ist der Node nach dem nächsten Start wieder weg.

Alternative über den custom-Ordner: den Inhalt des Pakets nach `~/.n8n/custom/n8n-nodes-werbebriefe24` entpacken (oder einen eigenen Ordner über die Umgebungsvariable `N8N_CUSTOM_EXTENSIONS` angeben) und n8n neu starten.

Zum Entwickeln startet `npm run dev` ein eigenes n8n mit dem Node (braucht Docker oder Podman, nutzt einen eigenen Ordner `~/.n8n-node-cli` und berührt keine bestehende Installation).

## Veröffentlichen und Einreichen bei n8n (für den Betreiber)

Die Schritte stehen in [SUBMISSION.md](SUBMISSION.md).

## Beispiel-Workflow

`examples/send-pdf-letter.json` lässt sich in n8n importieren:

1. **Manueller Start**
2. **Download PDF** (HTTP Request, Antwort als Datei im Binärfeld `data`; die Adresse ist ein Platzhalter)
3. **Send PDF as letter** (Werbebriefe24 → Letter → Send PDF, Binärfeld `data`, schwarz-weiß, einseitig)

Nach dem Import die Zugangsdaten „Werbebriefe24 API“ im Node auswählen. Lass den Modus zum Ausprobieren auf **Test**.

Für Benachrichtigungen: **Werbebriefe24 Trigger** (Event **Letter Held**) → z. B. E-Mail- oder Chat-Node mit `{{ $json.filename_original }}` und `{{ $json.message }}`.

## Entwicklung

```bash
npm ci
npm run lint       # Regeln von n8n
npm run typecheck  # TypeScript inklusive Tests
npm test           # Tests mit Abdeckung (HTTP ist immer ein Mock)
npm run build
```

Aufbau:

| Pfad | Inhalt |
| --- | --- |
| `credentials/` | Zugangsdaten |
| `nodes/Werbebriefe24/shared/transport.ts` | API-Client (Anmeldung, Antworthülle, Fehler) |
| `nodes/Werbebriefe24/shared/errors.ts` | Fehlerübersetzung |
| `nodes/Werbebriefe24/shared/letter.ts` | Aufbau und Prüfung der Anfragen |
| `nodes/Werbebriefe24/shared/dedupe.ts` | Merkliste des Triggers |
| `nodes/Werbebriefe24/descriptions/` | Felder der Oberfläche |
| `nodes/Werbebriefe24/actions/`, `methods/` | Operationen und Auswahllisten |
| `test/` | Tests |

## Bekannte Grenzen

**Kompatibilität**

- Gebaut und getestet mit `n8n-workflow` 3.5.3 und `@n8n/node-cli` 1.5.5 unter Node.js 24; die Vorlage von n8n nennt Node.js 22 oder neuer.
- Die Mindestversion von n8n ist nicht ermittelt.
- Das Paket hat keine Laufzeit-Abhängigkeiten.

**Grenzen des Triggers**

- Die Auftragsliste liefert höchstens die 100 neuesten Briefe je Filter (nach Anlagedatum). Werden zwischen zwei Abrufen mehr als 100 Briefe versendet, oder wird ein alter Brief erst fertig, wenn es schon 100 neuere versendete gibt, kann der Trigger ihn verpassen. Bei großen Mengen einen kurzen Takt wählen.
- Der Trigger merkt sich bis zu 1000 Kennungen. Ein Brief wird je Ereignis nur einmal gemeldet, auch wenn er später ein zweites Mal angehalten wird.
- Briefe aus Sammel- und Listenaufträgen stehen nicht einzeln in der Auftragsliste und lösen den Trigger deshalb nicht aus.
- In der Kunden-API v1 wurde kein Rückruf (Webhook) gefunden; der Trigger arbeitet deshalb mit Polling.

**Nicht enthalten (die Schnittstelle kann es, der Node noch nicht)**

- Sammel-PDF (`serial_letter`) und Empfängerlisten für Vorlagen (`recipients`, bis 500) samt Statusabfrage und Löschen (`/serial/{id}`).
- Produktaufträge (`/product-orders`).
- Prüfsumme der Datei (`base64_file_checksum`) und Anmeldung im Anfragetext (`auth`); der Node sendet die Zugangsdaten immer als Header.
- `specification.shipping` ist fest `national`; die Schnittstelle unterstützt nur den Versand im Inland.

**Verhalten, das auffallen kann**

- Der Verbindungstest der Zugangsdaten läuft in n8n selbst und prüft die Base URL nicht so streng wie der Node: Bei einer `http://`-Adresse würden Key und Secret dort unverschlüsselt gesendet. Trage nur `https://`-Adressen ein und lass den Schrägstrich am Ende weg.
- Liefert **Get Many** keine Einträge, gibt der Node kein Item aus und die folgenden Nodes laufen nicht. Bei Bedarf im Node „Always Output Data“ einschalten.
- **Send At** (Versandtermin) braucht eine Zeitzone (`+01:00` oder `Z`). Ohne Zeitzone lehnt der Node ab, weil der Zeitpunkt sonst mehrdeutig wäre.
- Die Schnittstelle kennt bei **Send From Template** auch Anschriften nur über Platzhalter. Der Node verlangt die Anschrift immer in den Empfängerfeldern.
- Der Statuscode 409 (Duplikat) ist im Quelltext der Schnittstelle vorgesehen, steht aber nicht in deren Doku. Der Node übersetzt ihn trotzdem. Üblich ist: ein Duplikat wird mit Stand `hold` und `duplicate: true` angelegt.

## Support

- Fragen zu Konto, Briefen oder Rechnungen: [hallo@werbebriefe24.de](mailto:hallo@werbebriefe24.de)
- Fehler und Wünsche zu diesem Node: [GitHub-Issues](https://github.com/Mailmanufaktur-GmbH/n8n-nodes-werbebriefe24/issues)

## Lizenz

[MIT](LICENSE.md)
