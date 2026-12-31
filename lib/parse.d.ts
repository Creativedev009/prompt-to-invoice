import type { ParsedInvoice } from "./types";

export declare function parseInvoicePrompt(
  prompt: string,
  options?: { today?: Date }
): ParsedInvoice;

export default parseInvoicePrompt;
