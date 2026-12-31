/**
 * Deterministic, offline invoice prompt parser.
 *
 * Turns one sentence such as
 *   "Invoice Acme Studio $1,200 for website design and $300 for hosting,
 *    18% tax, due in 14 days"
 * into a structured invoice draft. No network, no API key, no dependencies,
 * so the demo works for anyone who clones the repo. The optional AI route
 * (app/api/parse/route.ts) returns the exact same shape.
 *
 * Written as plain JavaScript with JSDoc types (see lib/parse.d.ts) so the
 * test suite can import it with `node --test` and zero installs.
 *
 * @typedef {Object} ParsedItem
 * @property {string} description
 * @property {number} quantity
 * @property {number} rate
 *
 * @typedef {Object} ParsedInvoice
 * @property {string} clientName
 * @property {string} currency        ISO code: USD, GBP, EUR or INR
 * @property {ParsedItem[]} items
 * @property {number} taxRate         Percent, e.g. 18 means 18%
 * @property {"percent"|"fixed"} discountType
 * @property {number} discountValue   Percent or fixed amount, per discountType
 * @property {string} issueDate       ISO date, yyyy-mm-dd
 * @property {string} dueDate         ISO date, yyyy-mm-dd
 * @property {string} invoiceNumber   Empty string when not stated in the prompt
 * @property {string} notes
 */

const CURRENCY_SYMBOLS = { "$": "USD", "£": "GBP", "€": "EUR", "₹": "INR" };

const CURRENCY_WORDS = [
  [/\b(usd|dollars?)\b/i, "USD"],
  [/\b(gbp|pounds?|quid)\b/i, "GBP"],
  [/\b(eur|euros?)\b/i, "EUR"],
  [/\b(inr|rupees?|rs\.?)\b/i, "INR"],
];

const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function cleanNumber(raw) {
  return Number(String(raw).replace(/,/g, ""));
}

function titleCase(text) {
  const trimmed = text.trim().replace(/\s+/g, " ");
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : trimmed;
}

/** Currency from a symbol first (most reliable), then from a currency word. */
function detectCurrency(text) {
  for (const [symbol, code] of Object.entries(CURRENCY_SYMBOLS)) {
    if (text.includes(symbol)) return code;
  }
  for (const [pattern, code] of CURRENCY_WORDS) {
    if (pattern.test(text)) return code;
  }
  return "USD";
}

/** "18% tax", "tax 18%", "18% GST", "VAT at 20%" and friends. */
function detectTaxRate(text) {
  const patterns = [
    /(\d+(?:\.\d+)?)\s*%\s*(?:tax|gst|vat)/i,
    /(?:tax|gst|vat)(?:\s*(?:rate|at|of))?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return Math.min(cleanNumber(match[1]), 100);
  }
  return 0;
}

/** "10% discount" is a percent; "discount $50" / "$50 off" is a fixed amount. */
function detectDiscount(text) {
  const percent = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:discount|off)/i);
  if (percent) {
    return { discountType: "percent", discountValue: Math.min(cleanNumber(percent[1]), 100) };
  }
  const fixed =
    text.match(/discount\s*(?:of\s*)?[$£€₹]?\s*(\d[\d,]*(?:\.\d+)?)/i) ||
    text.match(/[$£€₹]\s*(\d[\d,]*(?:\.\d+)?)\s*(?:discount|off)\b/i);
  if (fixed) return { discountType: "fixed", discountValue: cleanNumber(fixed[1]) };
  return { discountType: "percent", discountValue: 0 };
}

/**
 * Due date from "due in 14 days", "net 30", "due tomorrow", "due next week",
 * "due 15 Jan", "due on January 15, 2027" or an ISO date. Defaults to 14 days.
 */
function detectDueDate(text, today) {
  const inDays = text.match(/due\s+in\s+(\d+)\s*(day|week|month)s?/i);
  if (inDays) {
    const n = Number(inDays[1]);
    const unit = inDays[2].toLowerCase();
    return addDays(today, unit === "week" ? n * 7 : unit === "month" ? n * 30 : n);
  }

  const net = text.match(/\bnet\s*(\d+)\b/i);
  if (net) return addDays(today, Number(net[1]));

  if (/due\s+tomorrow/i.test(text)) return addDays(today, 1);
  if (/due\s+next\s+week/i.test(text)) return addDays(today, 7);
  if (/due\s+(?:today|on\s+receipt)/i.test(text)) return new Date(today);

  const iso = text.match(/due\s+(?:on\s+)?(\d{4})-(\d{2})-(\d{2})/i);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

  // "due 15 Jan" / "due 15 January 2027"
  let named = text.match(/due\s+(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?(?:\s+(\d{4}))?/i);
  if (named && MONTHS[named[2].toLowerCase().slice(0, 4)] !== undefined) {
    return namedDate(today, Number(named[1]), named[2], named[3]);
  }
  // "due Jan 15" / "due on January 15, 2027"
  named = text.match(/due\s+(?:on\s+)?([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/i);
  if (named && MONTHS[named[1].toLowerCase().slice(0, 4)] !== undefined) {
    return namedDate(today, Number(named[2]), named[1], named[3]);
  }

  return addDays(today, 14);
}

function namedDate(today, day, monthName, yearRaw) {
  const month = MONTHS[monthName.toLowerCase().slice(0, 4)] ??
    MONTHS[monthName.toLowerCase().slice(0, 3)];
  let year = yearRaw ? Number(yearRaw) : today.getFullYear();
  let date = new Date(year, month, day);
  // A bare "due 15 Jan" typed in December means next January, not last January.
  if (!yearRaw && date < addDays(today, -1)) {
    year += 1;
    date = new Date(year, month, day);
  }
  return date;
}

function detectInvoiceNumber(text) {
  const match = text.match(
    /(?:invoice\s*(?:number|no\.?|#)?|inv\.?)\s*#?\s*([A-Za-z]{0,4}-?\d[\w-]*)/i
  );
  // Guard against "invoice Acme" style prompts where the next token is a name.
  if (match && /\d/.test(match[1]) && !/^(in|on|for)$/i.test(match[1])) {
    return match[1].toUpperCase();
  }
  return "";
}

/**
 * Client name from "Invoice Acme Studio $...", "Bill Bright Dental for ...",
 * "Invoice to Sarah Lee, ..." or "client: Acme Studio".
 */
function detectClientName(text) {
  const labelled = text.match(/client\s*:\s*([^,.;$£€₹]+)/i);
  if (labelled) return titleCase(labelled[1]);

  const patterns = [
    /^\s*(?:please\s+)?(?:invoice|bill|charge)\s+(?:to\s+)?(.+?)(?=\s+(?:for\b|[$£€₹]|\d)|,|;|$)/i,
    /^\s*(?:invoice|bill)\s+for\s+(.+?)(?=\s+(?:for\b|[$£€₹]|\d)|,|;|$)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const name = match[1].trim().replace(/\s+/g, " ");
      // Reject captures that are really the work description, e.g. "Invoice for design".
      if (name && name.split(" ").length <= 5 && !/^(the|a|an)\s/i.test(name)) {
        return titleCase(name);
      }
    }
  }
  return "";
}

/** Strip prompt scaffolding from a segment, leaving the work description. */
function cleanDescription(segment, clientName) {
  let text = ` ${segment} `;
  text = text.replace(/[$£€₹]\s*\d[\d,]*(?:\.\d+)?/g, " ");
  text = text.replace(/\b\d[\d,]*(?:\.\d+)?\s*(?:usd|gbp|eur|inr|dollars?|pounds?|euros?|rupees?)\b/gi, " ");
  text = text.replace(/^\s*(?:please\s+)?(?:invoice|bill|charge)\s+(?:to\s+)?/i, " ");
  if (clientName) {
    text = text.replace(new RegExp(clientName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " ");
  }
  text = text
    .replace(/\b(?:for|at|per|each|total|amount|price|cost)\b/gi, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:hours?|hrs?|days?|units?|items?|sessions?|pages?)\b/gi, " ")
    .replace(/\b(?:hours?|hrs?|units?|sessions?)\b/gi, " ")
    .replace(/\bx\s*\d+\b/gi, " ")
    .replace(/[^a-zA-Z0-9&/' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:of|the|a|an)\s+/i, "");
  return titleCase(text);
}

const AMOUNT = /[$£€₹]\s*(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:usd|gbp|eur|inr|dollars?|pounds?|euros?|rupees?)\b/i;

/**
 * Line items. The prompt is split into segments on commas, semicolons,
 * " and " and " plus ". Each segment that carries an amount becomes an item.
 * Quantity forms supported:
 *   "3 hours of consulting at $150 per hour"
 *   "2 x logo concepts at $250"
 *   "logo concepts x2 $500"  (amount is the line total, rate is derived)
 */
function detectItems(text, clientName) {
  const segments = text
    // Split on commas, but never on the thousands comma inside "$1,200".
    .split(/(?:(?<!\d),|,(?!\d)|;|\s+and\s+|\s+plus\s+)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const items = [];
  for (const segment of segments) {
    // Segments that only carry tax, discount or due-date instructions.
    if (/^\s*(?:\d+(?:\.\d+)?\s*%\s*)?(?:tax|gst|vat|discount)\b/i.test(segment)) continue;
    if (/^\s*(?:due\b|net\s*\d+\b)/i.test(segment)) continue;
    if (/\b(?:tax|gst|vat)\b/i.test(segment) && !AMOUNT.test(segment)) continue;

    const amountMatch = segment.match(AMOUNT);
    if (!amountMatch) continue;
    const amount = cleanNumber(amountMatch[1] || amountMatch[2]);

    // Skip a fixed discount amount masquerading as an item.
    if (/\b(?:discount|off)\b/i.test(segment) && !/\bfor\b/i.test(segment)) continue;

    let quantity = 1;
    let rate = amount;

    const qtyRate = segment.match(
      /(\d+(?:\.\d+)?)\s*(?:x|hours?|hrs?|days?|units?|items?|sessions?|pages?)\b[^$£€₹]*?(?:at|@)\s*[$£€₹]?\s*(\d[\d,]*(?:\.\d+)?)/i
    );
    const trailingQty = segment.match(/\bx\s*(\d+(?:\.\d+)?)\b/i);

    if (qtyRate) {
      quantity = cleanNumber(qtyRate[1]);
      rate = cleanNumber(qtyRate[2]);
    } else if (trailingQty && cleanNumber(trailingQty[1]) > 1) {
      quantity = cleanNumber(trailingQty[1]);
      rate = Math.round((amount / quantity) * 100) / 100;
    }

    const description = cleanDescription(segment, clientName) || "Services";
    items.push({ description, quantity, rate });
  }

  if (items.length === 0) {
    // No amount anywhere: keep the work description so the user can price it.
    const forMatch = text.match(/\bfor\s+(.+?)(?:,|;|\bdue\b|$)/i);
    items.push({
      description: forMatch ? titleCase(forMatch[1]) : "Services",
      quantity: 1,
      rate: 0,
    });
  }
  return items;
}

/**
 * Parse a one-sentence invoice prompt into a structured draft.
 * @param {string} prompt
 * @param {{ today?: Date }} [options]
 * @returns {ParsedInvoice}
 */
export function parseInvoicePrompt(prompt, options = {}) {
  const text = String(prompt || "").trim();
  const today = options.today ? new Date(options.today) : new Date();
  today.setHours(0, 0, 0, 0);

  const clientName = detectClientName(text);
  const { discountType, discountValue } = detectDiscount(text);

  return {
    clientName,
    currency: detectCurrency(text),
    items: detectItems(text, clientName),
    taxRate: detectTaxRate(text),
    discountType,
    discountValue,
    issueDate: toISODate(today),
    dueDate: toISODate(detectDueDate(text, today)),
    invoiceNumber: detectInvoiceNumber(text),
    notes: "",
  };
}

export default parseInvoicePrompt;
