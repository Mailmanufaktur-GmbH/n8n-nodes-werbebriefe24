# n8n-nodes-werbebriefe24

This is an [n8n](https://n8n.io) community node for [Werbebriefe24](https://app.werbebriefe24.de), a German service that prints business letters and sends them by postal mail. With it, a workflow can send a letter from a finished PDF file or from a template, calculate prices, read the account balance, and react when a letter is sent or put on hold.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

This package is a community node. It is not made by n8n. Letters can only be sent to recipients in Germany.

Deutsche Fassung: [README.de.md](README.de.md)

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Trigger](#trigger) · [Example workflow](#example-workflow) · [Messages](#messages) · [Known limitations](#known-limitations) · [Compatibility](#compatibility) · [Support](#support)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

1. In n8n, open **Settings → Community Nodes → Install**.
2. Enter `n8n-nodes-werbebriefe24` as the package name and confirm.

In queue mode, or without this screen, install it by hand and restart n8n:

```bash
docker exec -it n8n sh
mkdir -p ~/.n8n/nodes
cd ~/.n8n/nodes
npm i n8n-nodes-werbebriefe24
```

With Docker, `~/.n8n` (inside the container `/home/node/.n8n`) has to be on a persistent volume. Otherwise the node is gone after the next start.

## Credentials

You need a Werbebriefe24 account. Create an API key in the Werbebriefe24 app under "API-Zugang" (API access). The secret is shown only once.

In n8n, create a credential of the type **Werbebriefe24 API**:

| Field | Meaning |
| --- | --- |
| API Key, API Secret | The key pair from your Werbebriefe24 account. |
| Mode | **Test** (default): letters are created and checked, but not printed and not charged. **Live**: real mailing; letters are printed, mailed and charged. |
| Base URL | Default `https://app.werbebriefe24.de/api/v1`. Change it only if you use a different environment. `http://` is only accepted for `localhost`. |

The credential test reads your balance (`GET /balance`). In **Live** mode it answers "Not allowed" as long as your account is not enabled for live mailing.

The node sends the key, the secret and the mode as request headers (`X-Api-Key`, `X-Api-Secret`, `X-Api-Mode`) over HTTPS.

## Operations

Node **Werbebriefe24**:

| Resource | Operation | What it does |
| --- | --- | --- |
| Letter | Send PDF | Takes a PDF file from a binary field of the input and submits it as a letter (`POST /printjobs`). |
| Letter | Send From Template | Fills a template of your account with a recipient address and placeholder values (`POST /printjobs`). You choose the template from a list. |
| Letter | Get Many | Returns your letters, optionally filtered by status (`GET /printjobs`). |
| Price | Calculate | Returns the price for a number of pages and the print options (`POST /price`). |
| Balance | Get | Returns your balance in euros (`GET /balance`). |
| Template | Get Many | Returns your templates with their placeholders (`GET /templates`). |
| Stationery | Get Many | Returns the stationery stored in your account (`GET /stationery`). |

Notes on the letter operations:

- **Send PDF:** Werbebriefe24 reads the recipient address from the address window on the first page (DIN 5008, A4 portrait, at most 20 MB). A PDF letter has no separate recipient fields.
- **Send From Template:** Street, Postal Code (exactly 5 digits) and City are required, plus Last Name or Company. Enter further template values under **Placeholders**. With the option **Validate Only**, nothing is sent; the response contains the number of pages and the price.
- **Print options:** Color (black and white or color), Print Mode (single-sided or double-sided), and optionally Registered Mail (single-sided only).
- **Options:** Allow Duplicate, Cost Center (at most 60 characters), File Name, Registered Mail, Release Immediately, Send At (with time zone, for example `2026-12-01T09:00:00+01:00`), Stationery.
- The node checks the input before it sends anything (for example postal code, file type, file size).

The node can also be used as a tool by an AI agent.

## Trigger

Node **Werbebriefe24 Trigger** polls the list of letters at the interval you set in the node.

| Event | Request |
| --- | --- |
| Letter Sent | `GET /printjobs?filter=done` |
| Letter Held | `GET /printjobs?filter=hold` |

- The trigger remembers the letters it has reported (in the workflow's static data) and does not report them again.
- Letters that already existed at the first poll are not reported.
- In test mode, letters stay in the status `draft`. The trigger therefore only reports letters sent in live mode.
- When you test the trigger manually, it returns the newest matching letter as a sample.

Known limits of the trigger:

- The list returns at most the 100 newest letters per status (by creation date). If more than 100 letters are sent between two polls, or an old letter is completed when there are already 100 newer sent ones, the trigger can miss it. Choose a short interval for large volumes.
- The trigger remembers up to 1000 letter IDs. A letter is reported once per event, even if it is put on hold a second time later.
- Letters from batch and list jobs are not listed individually and therefore do not start the workflow.
- The customer API v1 offers no webhook, which is why the trigger polls.

## Example workflow

[`examples/send-pdf-letter.json`](examples/send-pdf-letter.json) can be imported into n8n:

1. **Manual trigger**
2. **Download PDF** (HTTP Request, response as a file in the binary field `data`; the URL is a placeholder)
3. **Send PDF as letter** (Werbebriefe24 → Letter → Send PDF, binary field `data`, black and white, single-sided)

After the import, select your **Werbebriefe24 API** credential in the node. Leave the mode on **Test** while you try it out.

For notifications, connect **Werbebriefe24 Trigger** (event **Letter Held**) to an email or chat node and use `{{ $json.filename_original }}` and `{{ $json.message }}`.

## Messages

When the API rejects a request, the node shows a short English message. The API itself answers in German; its original message is passed through unchanged as the description below.

| HTTP | Message |
| --- | --- |
| 400 | The request is invalid. |
| 401 | Authentication was rejected. Check API Key and API Secret. |
| 402 | Your balance is too low. |
| 403 | Not allowed (account not enabled for this mode, or data processing agreement not confirmed). |
| 404 | Not found. |
| 409 | This letter already exists (duplicate). |
| 413 | The request is too large (at most 20 MB per file). |
| 422 | The letter could not be processed. Missing values are listed. |
| 429 | Too many requests (at most 120 per minute). |
| 500 and above | Werbebriefe24 could not handle the request. |

With **Continue On Fail**, the workflow keeps running. The affected item then contains `error`, `description` and, for API responses, `httpCode`.

## Known limitations

Not included yet (the API supports it, the node does not):

- Batch PDFs (`serial_letter`) and recipient lists for templates (`recipients`), including their status and deletion.
- Product orders (`/product-orders`).
- File checksum (`base64_file_checksum`) and authentication in the request body; the node always sends the credentials as headers.
- Shipping is always national; the API only supports mailing within Germany.

Behavior worth knowing:

- n8n itself runs the credential test, and it checks the Base URL less strictly than the node does. Only enter `https://` addresses and leave out the trailing slash.
- If **Get Many** finds nothing, the node returns no item and the following nodes do not run. Turn on **Always Output Data** in the node settings if you need them to.
- **Send At** needs a time zone (`+01:00` or `Z`). Without one the node rejects the value, because the time would be ambiguous.
- For **Send From Template**, the node always expects the address in the recipient fields.

## Compatibility

- Built and tested with `n8n-workflow` 3.5.3 and `@n8n/node-cli` 1.5.5 on Node.js 24. The n8n starter template asks for Node.js 22 or newer.
- The minimum n8n version has not been determined.
- The package has no runtime dependencies.

## Development

```bash
npm ci
npm run lint       # n8n rules
npm run typecheck  # TypeScript including tests
npm test           # tests with coverage (HTTP is always mocked)
npm run build
```

| Path | Content |
| --- | --- |
| `credentials/` | Credential type |
| `nodes/Werbebriefe24/shared/transport.ts` | API client (authentication, response envelope, messages) |
| `nodes/Werbebriefe24/shared/errors.ts` | Messages for API status codes |
| `nodes/Werbebriefe24/shared/letter.ts` | Building and validating requests |
| `nodes/Werbebriefe24/shared/dedupe.ts` | Memory of the trigger |
| `nodes/Werbebriefe24/descriptions/` | Fields of the user interface |
| `nodes/Werbebriefe24/actions/`, `methods/` | Operations and dropdown lists |
| `test/` | Tests |

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Werbebriefe24 API documentation](https://app.werbebriefe24.de/docs/api) (requires a Werbebriefe24 login)

## Support

- Questions about your Werbebriefe24 account, letters or invoices: [hallo@werbebriefe24.de](mailto:hallo@werbebriefe24.de)
- Bugs and feature requests for this node: [GitHub issues](https://github.com/Mailmanufaktur-GmbH/n8n-nodes-werbebriefe24/issues)

## License

[MIT](LICENSE.md)
