export type CurrencyCode = "USD" | "GBP" | "EUR" | "INR";

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  rate: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientDetails: string;
  fromName: string;
  fromDetails: string;
  currency: CurrencyCode;
  items: InvoiceItem[];
  taxRate: number;
  discountType: "percent" | "fixed";
  discountValue: number;
  issueDate: string;
  dueDate: string;
  notes: string;
  updatedAt: number;
}

/** Shape returned by both the local parser and the optional AI route. */
export interface ParsedInvoice {
  clientName: string;
  currency: CurrencyCode;
  items: Array<{ description: string; quantity: number; rate: number }>;
  taxRate: number;
  discountType: "percent" | "fixed";
  discountValue: number;
  issueDate: string;
  dueDate: string;
  invoiceNumber: string;
  notes: string;
}
