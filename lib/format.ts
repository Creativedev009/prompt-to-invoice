import type { CurrencyCode, Invoice } from "./types";

const LOCALES: Record<CurrencyCode, string> = {
  USD: "en-US",
  GBP: "en-GB",
  EUR: "en-IE",
  INR: "en-IN",
};

/** Round to 2 decimals, avoiding binary floating point surprises. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat(LOCALES[currency], {
    style: "currency",
    currency,
  }).format(amount);
}

export function formatDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export interface InvoiceTotals {
  subtotal: number;
  discount: number;
  taxable: number;
  tax: number;
  total: number;
}

/**
 * Totals with rounding at each step, the way accounting tools do it:
 * discount comes off first, tax applies to what is left.
 */
export function computeTotals(
  invoice: Pick<Invoice, "items" | "taxRate" | "discountType" | "discountValue">
): InvoiceTotals {
  const subtotal = round2(
    invoice.items.reduce((sum, item) => sum + item.quantity * item.rate, 0)
  );
  const rawDiscount =
    invoice.discountType === "percent"
      ? (subtotal * invoice.discountValue) / 100
      : invoice.discountValue;
  const discount = round2(Math.min(Math.max(rawDiscount, 0), subtotal));
  const taxable = round2(subtotal - discount);
  const tax = round2((taxable * invoice.taxRate) / 100);
  const total = round2(taxable + tax);
  return { subtotal, discount, taxable, tax, total };
}
