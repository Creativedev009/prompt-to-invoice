import { NextResponse } from "next/server";
import { parseInvoicePrompt } from "@/lib/parse";
import type { CurrencyCode, ParsedInvoice } from "@/lib/types";

/**
 * Optional AI parsing.
 *
 * With no ANTHROPIC_API_KEY set, this route simply returns the built-in
 * offline parser result, so the app works for anyone who clones it.
 * With a key set, the prompt is sent to the Anthropic Messages API from
 * the server (the key never reaches the browser), the JSON reply is
 * validated field by field, and any failure falls back to the local parser.
 */

const CURRENCIES: CurrencyCode[] = ["USD", "GBP", "EUR", "INR"];

function clampNumber(value: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

function cleanString(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function cleanDate(value: unknown, fallback: string): string {
  const text = cleanString(value, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text))
    ? text
    : fallback;
}

/** Trust nothing from the model: rebuild a safe invoice from its reply. */
function sanitise(raw: unknown, fallback: ParsedInvoice): ParsedInvoice {
  if (!raw || typeof raw !== "object") return fallback;
  const data = raw as Record<string, unknown>;

  const rawItems = Array.isArray(data.items) ? data.items.slice(0, 50) : [];
  const items = rawItems
    .map((entry) => {
      const item = (entry ?? {}) as Record<string, unknown>;
      return {
        description: cleanString(item.description, 160) || "Services",
        quantity: clampNumber(item.quantity, 0, 100000, 1),
        rate: clampNumber(item.rate, 0, 100000000),
      };
    })
    .filter((item) => item.description.length > 0);

  const currency = CURRENCIES.includes(data.currency as CurrencyCode)
    ? (data.currency as CurrencyCode)
    : fallback.currency;

  return {
    clientName: cleanString(data.clientName, 120) || fallback.clientName,
    currency,
    items: items.length > 0 ? items : fallback.items,
    taxRate: clampNumber(data.taxRate, 0, 100),
    discountType: data.discountType === "fixed" ? "fixed" : "percent",
    discountValue: clampNumber(data.discountValue, 0, 100000000),
    issueDate: cleanDate(data.issueDate, fallback.issueDate),
    dueDate: cleanDate(data.dueDate, fallback.dueDate),
    invoiceNumber: cleanString(data.invoiceNumber, 40),
    notes: cleanString(data.notes, 500),
  };
}

async function parseWithAI(
  prompt: string,
  fallback: ParsedInvoice
): Promise<ParsedInvoice> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return fallback;

  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";
  const today = fallback.issueDate;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system:
          "You extract invoice data from one sentence. Reply with JSON only, no markdown fences. " +
          `Today is ${today}. Schema: {"clientName": string, "currency": "USD"|"GBP"|"EUR"|"INR", ` +
          '"items": [{"description": string, "quantity": number, "rate": number}], "taxRate": number (percent), ' +
          '"discountType": "percent"|"fixed", "discountValue": number, "issueDate": "yyyy-mm-dd", ' +
          '"dueDate": "yyyy-mm-dd", "invoiceNumber": string, "notes": string}. ' +
          "Use 0 or empty string when a value is not stated. Default due date is 14 days after today.",
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) return fallback;

    const payload = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text = payload.content?.find((block) => block.type === "text")?.text ?? "";
    const jsonText = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    if (!jsonText) return fallback;

    return sanitise(JSON.parse(jsonText), fallback);
  } catch {
    // Network error, timeout or malformed JSON: the local parser already
    // produced a good draft, so the user never sees a failure.
    return fallback;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  let prompt = "";
  try {
    const body = (await request.json()) as { prompt?: unknown };
    prompt = typeof body.prompt === "string" ? body.prompt.slice(0, 2000) : "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!prompt.trim()) {
    return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
  }

  const local = parseInvoicePrompt(prompt);
  const aiEnabled = Boolean(process.env.ANTHROPIC_API_KEY);
  const invoice = aiEnabled ? await parseWithAI(prompt, local) : local;

  return NextResponse.json({ invoice, source: aiEnabled ? "ai" : "local" });
}
