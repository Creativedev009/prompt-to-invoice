<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:4a0e24,55:7a1738,100:b03a5b&height=200&section=header&text=Prompt%20to%20Invoice&fontSize=46&fontColor=ffffff&fontAlignY=38&desc=One%20sentence%20in.%20Clean%20invoice%20out.&descSize=18&descAlignY=58&animation=fadeIn" alt="Prompt to Invoice" width="100%" />

<img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js" />
<img src="https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React" />
<img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
<img src="https://img.shields.io/badge/Claude_API-optional-D97757?style=flat-square&logo=anthropic&logoColor=white" alt="Claude API optional" />
<img src="https://img.shields.io/badge/Licence-MIT-7A1738?style=flat-square" alt="MIT licence" />

**Type one sentence. Get a clean, editable invoice you can print or save as PDF.**

</div>

```text
Invoice Acme Studio $1,200 for website design and $300 for hosting, 18% tax, due in 14 days
```

becomes an invoice for Acme Studio with two line items, 18% tax, and a due
date 14 days out. Every field stays editable before you send it.

## What it does

- **One-sentence parsing:** client name, line items with amounts, tax percent
  (tax, GST or VAT wording), percent or fixed discount, currency from symbol
  or word ($, £, €, ₹, USD, GBP, EUR, INR), and due dates like "due in
  14 days", "net 30", "due 15 Jan" or "due tomorrow"
- **Quantity aware:** "3 hours of consulting at $150 per hour" and
  "logo concepts x2 $500" both become proper quantity and rate rows
- **Fully editable invoice:** client, your details, items with add and remove,
  quantity, rate, tax, discount, notes, currency selector and date pickers,
  with live totals rounded the accounting way (discount first, then tax)
- **Print / Save as PDF:** a dedicated print stylesheet, so only the invoice
  sheet prints, clean on A4
- **Drafts with no account:** save, reopen and delete drafts in localStorage.
  Nothing leaves the browser unless you enable AI mode
- **Accessible and responsive:** real labels, visible focus states, keyboard
  usable, works on a phone

## Two parsing modes

| Mode | Needs | How it works |
|---|---|---|
| Offline parser (default) | Nothing | A deterministic parser in `lib/parse.js` reads the sentence locally. Clone, install, run. Zero keys. |
| AI mode (optional) | `ANTHROPIC_API_KEY` | The server route calls the Anthropic Messages API, validates and sanitises the JSON reply field by field, and falls back to the offline parser on any error. The key never reaches the browser. |

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 and try a sample prompt.

Run the parser tests (no install needed, plain Node):

```bash
npm test
```

## Enable AI mode

```bash
cp .env.example .env.local
# add your key: ANTHROPIC_API_KEY=...
# optional: ANTHROPIC_MODEL=claude-sonnet-4-5
npm run dev
```

Without a key the app behaves exactly the same for the user, it just parses
offline and says so in the status line.

## How the offline parser works

`lib/parse.js` is a pure function with no dependencies, written in plain
JavaScript with JSDoc types so `node --test` can import it directly
(`lib/parse.d.ts` gives TypeScript the same shape). It works in passes:

1. Currency from symbol first, then from a currency word
2. Tax and discount from percent and fixed-amount patterns
3. Due date from relative phrases, net terms, named dates and ISO dates
4. Client name from "Invoice X", "Bill X for" or "client: X"
5. Line items by splitting the sentence into segments, one amount per item,
   with quantity forms for hourly work and multipliers. Thousands commas
   inside amounts like $1,200 are protected before splitting

The test suite in `tests/parse.test.mjs` covers the headline example, rupees
with GST, hourly billing with discount and net terms, named dates, fixed
discounts, invoice numbers and empty input.

## Tech stack

- Next.js 15 App Router, React 19, TypeScript
- Hand-written CSS, no Tailwind, no UI library, burgundy and silver theme
- No database. Drafts live in localStorage
- Optional Anthropic Messages API behind a server route with validation and
  offline fallback

## Project layout

```text
app/page.tsx            the whole UI: prompt box, editable invoice, drafts
app/globals.css         theme, responsive layout, print stylesheet
app/api/parse/route.ts  optional AI parsing with validation and fallback
lib/parse.js            deterministic offline parser (pure, tested)
lib/types.ts            invoice and parser types
lib/format.ts           money, dates and totals with step rounding
tests/parse.test.mjs    parser tests, run with npm test
```

## Author

Built by **Jasmeet Saini**, WordPress, WooCommerce, Shopify and AI app
developer, 6+ years, remote from India.

[Portfolio](https://creativesolutiondev.com) ·
[LinkedIn](https://www.linkedin.com/in/jasmeet-saini-aa326320a) ·
[GitHub](https://github.com/Creativedev009)

**Have a project or a role in mind?** Get in touch through the portfolio.

## Licence

MIT. Use it, fork it, ship it.
