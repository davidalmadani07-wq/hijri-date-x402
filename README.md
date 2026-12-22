# Hijri Date x402

A pay-per-call API that converts dates between the **Gregorian** and the **Hijri (Islamic)** calendar, paid with
**x402** on **Stellar**: $0.01 in USDC per conversion, no account and no API key for the buyer.

It is built for AI agents and small apps that need a Hijri date now and then (a prayer or fasting reminder, an
event page, an invoice that shows both dates) and would rather pay one cent per call than run a calendar library
or sign up for a subscription. An agent asks, gets `402 Payment Required`, pays, and gets the answer in the same
request.

Built from the [Wasit starter](https://github.com/wasit-labs/wasit-starter) for the *Workshop and Build a Mini Agent*
(Stellar x Rise In x Wasit Labs), and checked with [Wasit](https://github.com/wasit-labs/wasit).

## What the agent does

| | |
| --- | --- |
| **Sells** | One date conversion: Gregorian → Hijri, or Hijri → Gregorian |
| **Route** | `POST /convert` (paid, $0.01) · `GET /health` (free) |
| **Calendars** | `islamic-umalqura` (default), `islamic-civil`, `islamic-tbla` |
| **Range** | Gregorian 1900-01-01 to 2100-12-31 · Hijri years 1318 to 1524 |
| **Languages** | Month and weekday names in English and Indonesian |
| **Payment** | x402 v2, `exact` scheme, USDC on Stellar testnet or mainnet |

The conversion runs on the seller itself, with the Islamic calendars built into Node.js (ICU). It calls no other
service, so an answer never depends on a third party being up, and there is no data to license.

> **Note.** These are calculated calendars. Dates announced by an authority that also uses moon sighting (for
> example Indonesia's Ministry of Religious Affairs) can differ by one day, most often for Ramadan, Shawwal and
> Dhu al-Hijjah.

## Request and answer

Send a JSON body:

| Field | Required | Value |
| --- | --- | --- |
| `date` | yes | `YYYY-MM-DD`. Gregorian when `to` is `hijri`, Hijri when `to` is `gregorian` |
| `to` | yes | `"hijri"` or `"gregorian"` |
| `calendar` | no | `"islamic-umalqura"` (default), `"islamic-civil"` or `"islamic-tbla"` |

Example: `{ "date": "2026-12-22", "to": "hijri" }` answers (after payment):

```json
{
  "request": { "date": "2026-12-22", "to": "hijri", "calendar": null },
  "gregorian": {
    "date": "2026-12-22", "year": 2026, "month": 12, "day": 22,
    "formatted": { "en": "Tuesday, 22 December 2026", "id": "Selasa, 22 Desember 2026" }
  },
  "hijri": {
    "date": "1448-07-13", "year": 1448, "month": 7, "day": 13,
    "monthName": { "en": "Rajab", "id": "Rajab" },
    "formatted": { "en": "13 Rajab 1448 AH", "id": "13 Rajab 1448 H" }
  },
  "weekday": { "en": "Tuesday", "id": "Selasa" },
  "calendar": "islamic-umalqura",
  "network": "stellar:testnet"
}
```

And `{ "date": "1447-09-01", "to": "gregorian" }` (1 Ramadan 1447) answers `"gregorian": { "date": "2026-02-18", … }`.

A request the service cannot answer (no `date`, a wrong format, a day that does not exist, a date out of range, an
unknown calendar) gets **400** with an `error` message, and **the payment is not settled**: the buyer is not charged.
Wasit's check X402-11 proves this on chain.

## Run it

You need Node.js 22 or later and git.

```sh
git clone https://github.com/<your-account>/hijri-date-x402
cd hijri-date-x402
npm ci
npm test
```

Put your own **testnet receiving address** (a public `G…` address with a USDC trustline, never a secret key) in
`environments.testnet.pinned.payTo` of `wasit.config.json`, then start the seller:

```sh
npm start
```

It prints `seller ready on http://127.0.0.1:4413/convert (POST, $0.01, stellar:testnet, …)`. A request without a
payment answers **402** with the price:

```sh
curl -i -X POST -H "content-type: application/json" -d '{"date":"2026-12-22","to":"hijri"}' http://127.0.0.1:4413/convert
```

To call it for real, use any x402 client with a Stellar payer, or let Wasit pay (below).

### Demo page

Open **http://127.0.0.1:4413/** in a browser while the seller runs. Pick a date and a direction, and the page sends
`POST /convert` **without a payment**. It shows the service's payment request in plain words: the price (0.01 USDC),
the network, the receiving address, the asset and how long a signed payment stays valid. Below it is an example of
the answer a paying agent gets. Nothing is paid or signed on this page; the page is in `public/index.html`.

## Check it with Wasit

Free checks (X402-01 to X402-05, no payment, no Stellar key):

```sh
npx -y @wasit-dev/cli@0.8.0 run --read-only --start
```

Payment checks on testnet (X402-01 to X402-11, test USDC only). Give Wasit a payer key **made only for testing**, in
your shell only:

```powershell
# Windows PowerShell
$env:STELLAR_PRIVATE_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'Testnet payer secret' -AsSecureString)).Password
npx -y @wasit-dev/cli@0.8.0 run --start 2>&1 | Tee-Object testnet-run.txt
Remove-Item Env:STELLAR_PRIVATE_KEY
```

```sh
# macOS / Linux
printf 'Testnet payer secret: '; read -rs STELLAR_PRIVATE_KEY; echo; export STELLAR_PRIVATE_KEY
npx -y @wasit-dev/cli@0.8.0 run --start 2>&1 | tee testnet-run.txt
unset STELLAR_PRIVATE_KEY
```

The read-only checks on mainnet, and the checks in GitHub Actions (`.github/workflows/wasit.yml`), follow Steps 5
and 6 of the [starter's README](https://github.com/wasit-labs/wasit-starter#step-5-the-checks-in-ci).

## Project layout

| File | What it does |
| --- | --- |
| `src/hijri.mjs` | The conversion: Gregorian ↔ Hijri, names, range and input checks |
| `src/routes.mjs` | The routes: the free demo page `/` and `/health`, and the paid `POST /convert` behind the x402 payment middleware |
| `public/index.html` | The demo page: sends a request without payment and shows the 402 payment request |
| `src/settings.mjs` | Reads the network, the facilitator key and the receiving address |
| `server.mjs` | Starts the seller (port 4413 on testnet, 4414 on mainnet) |
| `wasit.config.json` | Wasit's config: the environments, the paid route, a valid request and one it must refuse |
| `test/` | Offline tests (`npm test`): the conversion, the payment path, and the starter's safety tests |

## Keys

The seller holds **no Stellar secret key**. The facilitator (OpenZeppelin Channels on Stellar, or the public x402.org
facilitator on testnet) verifies and settles each payment and pays the network fee. The seller only needs the public
receiving address and, on mainnet, the facilitator's API key in `OZ_API_KEY`. Keep keys in your shell or your host's
secret settings, never in a file of this repository.

## Future work

Ideas for after the competition. None of them is built yet.

**More paid routes on the same seller**

- Convert many dates in one request (batch), priced a little higher than one date.
- A whole Hijri month as Gregorian dates, for example every day of Ramadan 1448.
- The Islamic holidays of a year: Eid al-Fitr, Eid al-Adha, Isra Mi'raj, Mawlid, Islamic New Year.
- Days between two dates, or a countdown to the next Ramadan.
- Recommended fasting days in a month: Mondays and Thursdays, the 13th–15th of each Hijri month, Arafah, Ashura.

**Closer to Indonesian practice**

- An "Indonesia" option that applies corrections from the Ministry of Religious Affairs (Kemenag) sighting
  decisions, so the answer matches the official date when it differs by one day from Umm al-Qura.
- Prayer times for a date and a city, and the qibla direction for a location, both computed offline.

**For agents**

- Publish the routes as an MCP tool, so an AI assistant can call them and pay per call over x402.
- A reminder agent that checks the Hijri date each day and sends notices such as "tomorrow is a fasting day".
- Serve agents that plan events, Hajj or Umrah trips, or school calendars.

**As a product**

- Deploy the seller to a public host and move to mainnet, so it earns real USDC.
- Let a person pay on the demo page with a Stellar wallet (for example Freighter) and see the real answer.

## License

MIT. Based on the Wasit starter by Wasit Labs.
