"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { parseInvoicePrompt } from "@/lib/parse";
import { computeTotals, formatDate, formatMoney } from "@/lib/format";
import type { CurrencyCode, Invoice, InvoiceItem, ParsedInvoice } from "@/lib/types";

const SAMPLES = [
  "Invoice Acme Studio $1,200 for website design and $300 for hosting, 18% tax, due in 14 days",
  "Bill Bright Dental ₹45,000 for website redesign, ₹6,000 for monthly maintenance, 18% GST, due in 7 days",
  "Invoice Sarah Lee for 3 hours of consulting at $150 per hour and $200 for travel, 10% discount, net 30",
];

const DRAFTS_KEY = "prompt-to-invoice-drafts-v1";
const CURRENCIES: CurrencyCode[] = ["USD", "GBP", "EUR", "INR"];

function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function autoInvoiceNumber(): string {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  return `INV-${stamp}-${String(Math.floor(1000 + Math.random() * 9000))}`;
}

function blankInvoice(): Invoice {
  const today = new Date();
  const due = new Date(today);
  due.setDate(due.getDate() + 14);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return {
    id: newId(),
    invoiceNumber: autoInvoiceNumber(),
    clientName: "",
    clientDetails: "",
    fromName: "Jasmeet Saini",
    fromDetails: "Creative Solution Dev\ncreativesolutiondev.com",
    currency: "USD",
    items: [{ id: newId(), description: "", quantity: 1, rate: 0 }],
    taxRate: 0,
    discountType: "percent",
    discountValue: 0,
    issueDate: iso(today),
    dueDate: iso(due),
    notes: "Thank you for your business.",
    updatedAt: Date.now(),
  };
}

function fromParsed(parsed: ParsedInvoice, previous: Invoice): Invoice {
  return {
    ...previous,
    id: newId(),
    invoiceNumber: parsed.invoiceNumber || autoInvoiceNumber(),
    clientName: parsed.clientName,
    currency: parsed.currency,
    items: parsed.items.map((item) => ({ id: newId(), ...item })),
    taxRate: parsed.taxRate,
    discountType: parsed.discountType,
    discountValue: parsed.discountValue,
    issueDate: parsed.issueDate,
    dueDate: parsed.dueDate,
    notes: parsed.notes || previous.notes,
    updatedAt: Date.now(),
  };
}

export default function Home() {
  const [invoice, setInvoice] = useState<Invoice>(() => blankInvoice());
  const [prompt, setPrompt] = useState(SAMPLES[0]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Invoice[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DRAFTS_KEY);
      if (saved) setDrafts(JSON.parse(saved) as Invoice[]);
    } catch {
      // Corrupt or unavailable storage should never break the app.
    }
  }, []);

  const persistDrafts = useCallback((next: Invoice[]) => {
    setDrafts(next);
    try {
      window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    } catch {
      setStatus("Drafts could not be saved in this browser.");
    }
  }, []);

  const totals = useMemo(() => computeTotals(invoice), [invoice]);

  const update = useCallback((patch: Partial<Invoice>) => {
    setInvoice((current) => ({ ...current, ...patch, updatedAt: Date.now() }));
  }, []);

  const updateItem = useCallback((id: string, patch: Partial<InvoiceItem>) => {
    setInvoice((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
      updatedAt: Date.now(),
    }));
  }, []);

  async function generate() {
    if (!prompt.trim()) {
      setStatus("Type a sentence first, or pick a sample below.");
      return;
    }
    setBusy(true);
    setStatus("Reading your sentence...");
    try {
      const response = await fetch("/api/parse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      if (!response.ok) throw new Error("parse failed");
      const data = (await response.json()) as {
        invoice: ParsedInvoice;
        source: "ai" | "local";
      };
      setInvoice((current) => fromParsed(data.invoice, current));
      setStatus(
        data.source === "ai"
          ? "Invoice ready, parsed with AI. Check every field before sending."
          : "Invoice ready, parsed offline. Check every field before sending."
      );
    } catch {
      // Even with the API unreachable, the local parser runs in the browser.
      setInvoice((current) => fromParsed(parseInvoicePrompt(prompt), current));
      setStatus("Invoice ready, parsed offline in your browser.");
    } finally {
      setBusy(false);
    }
  }

  function saveDraft() {
    const next = [
      { ...invoice, updatedAt: Date.now() },
      ...drafts.filter((draft) => draft.id !== invoice.id),
    ].slice(0, 30);
    persistDrafts(next);
    setStatus(`Draft ${invoice.invoiceNumber} saved in this browser.`);
  }

  function deleteDraft(id: string) {
    persistDrafts(drafts.filter((draft) => draft.id !== id));
  }

  const money = (amount: number) => formatMoney(amount, invoice.currency);

  return (
    <main className="page">
      <header className="hero no-print">
        <p className="eyebrow">Prompt to Invoice</p>
        <h1>One sentence in. Clean invoice out.</h1>
        <p className="lede">
          Describe the work in plain words. Get an editable invoice you can
          print or save as PDF. No account, no sign-up, drafts stay in your
          browser.
        </p>
      </header>

      <section className="prompt-card no-print" aria-labelledby="prompt-heading">
        <h2 id="prompt-heading">Describe your invoice</h2>
        <label htmlFor="prompt">Invoice prompt</label>
        <textarea
          id="prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={3}
          placeholder="Invoice Acme Studio $1,200 for website design, 18% tax, due in 14 days"
        />
        <div className="samples" aria-label="Sample prompts">
          {SAMPLES.map((sample, index) => (
            <button
              key={sample}
              type="button"
              className="chip"
              onClick={() => setPrompt(sample)}
            >
              Sample {index + 1}
            </button>
          ))}
        </div>
        <div className="actions">
          <button type="button" className="primary" onClick={generate} disabled={busy}>
            {busy ? "Generating..." : "Generate invoice"}
          </button>
          <button type="button" onClick={saveDraft}>
            Save draft
          </button>
          <button type="button" onClick={() => window.print()}>
            Print / Save as PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setInvoice(blankInvoice());
              setStatus("Blank invoice ready.");
            }}
          >
            New blank
          </button>
        </div>
        <p className="status" role="status" aria-live="polite">
          {status}
        </p>
      </section>

      <div className="workspace">
        <section className="sheet" aria-label="Invoice preview and editor">
          <div className="sheet-head">
            <div>
              <p className="invoice-word">INVOICE</p>
              <label className="field">
                <span>Invoice number</span>
                <input
                  value={invoice.invoiceNumber}
                  onChange={(event) => update({ invoiceNumber: event.target.value })}
                />
              </label>
            </div>
            <div className="dates">
              <label className="field">
                <span>Issued</span>
                <input
                  type="date"
                  value={invoice.issueDate}
                  onChange={(event) => update({ issueDate: event.target.value })}
                />
                <small>{formatDate(invoice.issueDate)}</small>
              </label>
              <label className="field">
                <span>Due</span>
                <input
                  type="date"
                  value={invoice.dueDate}
                  onChange={(event) => update({ dueDate: event.target.value })}
                />
                <small>{formatDate(invoice.dueDate)}</small>
              </label>
              <label className="field no-print">
                <span>Currency</span>
                <select
                  value={invoice.currency}
                  onChange={(event) =>
                    update({ currency: event.target.value as CurrencyCode })
                  }
                >
                  {CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="parties">
            <div>
              <h3>From</h3>
              <label className="field">
                <span className="sr-only">Your name</span>
                <input
                  value={invoice.fromName}
                  onChange={(event) => update({ fromName: event.target.value })}
                  placeholder="Your name"
                />
              </label>
              <label className="field">
                <span className="sr-only">Your details</span>
                <textarea
                  value={invoice.fromDetails}
                  onChange={(event) => update({ fromDetails: event.target.value })}
                  rows={2}
                  placeholder="Business, email, address"
                />
              </label>
            </div>
            <div>
              <h3>Billed to</h3>
              <label className="field">
                <span className="sr-only">Client name</span>
                <input
                  value={invoice.clientName}
                  onChange={(event) => update({ clientName: event.target.value })}
                  placeholder="Client name"
                />
              </label>
              <label className="field">
                <span className="sr-only">Client details</span>
                <textarea
                  value={invoice.clientDetails}
                  onChange={(event) => update({ clientDetails: event.target.value })}
                  rows={2}
                  placeholder="Client email, address"
                />
              </label>
            </div>
          </div>

          <table className="items">
            <thead>
              <tr>
                <th scope="col">Description</th>
                <th scope="col">Qty</th>
                <th scope="col">Rate</th>
                <th scope="col">Amount</th>
                <th scope="col" className="no-print">
                  <span className="sr-only">Row actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <label className="sr-only" htmlFor={`desc-${item.id}`}>
                      Description
                    </label>
                    <input
                      id={`desc-${item.id}`}
                      value={item.description}
                      onChange={(event) =>
                        updateItem(item.id, { description: event.target.value })
                      }
                      placeholder="What was the work?"
                    />
                  </td>
                  <td className="narrow">
                    <label className="sr-only" htmlFor={`qty-${item.id}`}>
                      Quantity
                    </label>
                    <input
                      id={`qty-${item.id}`}
                      type="number"
                      min="0"
                      step="0.5"
                      value={item.quantity}
                      onChange={(event) =>
                        updateItem(item.id, {
                          quantity: Number(event.target.value) || 0,
                        })
                      }
                    />
                  </td>
                  <td className="narrow">
                    <label className="sr-only" htmlFor={`rate-${item.id}`}>
                      Rate
                    </label>
                    <input
                      id={`rate-${item.id}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.rate}
                      onChange={(event) =>
                        updateItem(item.id, { rate: Number(event.target.value) || 0 })
                      }
                    />
                  </td>
                  <td className="amount">{money(item.quantity * item.rate)}</td>
                  <td className="no-print narrow">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove ${item.description || "item"}`}
                      onClick={() =>
                        update({
                          items: invoice.items.filter((row) => row.id !== item.id),
                        })
                      }
                      disabled={invoice.items.length === 1}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <button
            type="button"
            className="add-row no-print"
            onClick={() =>
              update({
                items: [
                  ...invoice.items,
                  { id: newId(), description: "", quantity: 1, rate: 0 },
                ],
              })
            }
          >
            + Add item
          </button>

          <div className="totals">
            <div className="adjust no-print">
              <label className="field">
                <span>Discount</span>
                <span className="inline-fields">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={invoice.discountValue}
                    onChange={(event) =>
                      update({ discountValue: Number(event.target.value) || 0 })
                    }
                    aria-label="Discount value"
                  />
                  <select
                    value={invoice.discountType}
                    onChange={(event) =>
                      update({
                        discountType: event.target.value as Invoice["discountType"],
                      })
                    }
                    aria-label="Discount type"
                  >
                    <option value="percent">%</option>
                    <option value="fixed">{invoice.currency}</option>
                  </select>
                </span>
              </label>
              <label className="field">
                <span>Tax %</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={invoice.taxRate}
                  onChange={(event) =>
                    update({ taxRate: Number(event.target.value) || 0 })
                  }
                />
              </label>
            </div>
            <dl>
              <div>
                <dt>Subtotal</dt>
                <dd>{money(totals.subtotal)}</dd>
              </div>
              {totals.discount > 0 && (
                <div>
                  <dt>Discount</dt>
                  <dd>-{money(totals.discount)}</dd>
                </div>
              )}
              {invoice.taxRate > 0 && (
                <div>
                  <dt>Tax ({invoice.taxRate}%)</dt>
                  <dd>{money(totals.tax)}</dd>
                </div>
              )}
              <div className="grand">
                <dt>Total due</dt>
                <dd>{money(totals.total)}</dd>
              </div>
            </dl>
          </div>

          <label className="field notes">
            <span>Notes</span>
            <textarea
              value={invoice.notes}
              onChange={(event) => update({ notes: event.target.value })}
              rows={2}
              placeholder="Payment terms, bank details, thank you note"
            />
          </label>
        </section>

        <aside className="drafts no-print" aria-labelledby="drafts-heading">
          <h2 id="drafts-heading">Saved drafts</h2>
          {drafts.length === 0 ? (
            <p className="muted">
              Nothing saved yet. Drafts live only in this browser, no account
              needed.
            </p>
          ) : (
            <ul>
              {drafts.map((draft) => (
                <li key={draft.id}>
                  <button
                    type="button"
                    className="draft-open"
                    onClick={() => {
                      setInvoice(draft);
                      setStatus(`Draft ${draft.invoiceNumber} opened.`);
                    }}
                  >
                    <strong>{draft.invoiceNumber}</strong>
                    <span>
                      {draft.clientName || "No client"} ·{" "}
                      {formatMoney(computeTotals(draft).total, draft.currency)}
                    </span>
                    <small>
                      Updated {new Date(draft.updatedAt).toLocaleDateString()}
                    </small>
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete draft ${draft.invoiceNumber}`}
                    onClick={() => deleteDraft(draft.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="how">
            <h3>How parsing works</h3>
            <p>
              A built-in offline parser reads the client, amounts, tax,
              discount, currency and due date from your sentence. Add an
              Anthropic API key on the server and the same sentence is parsed
              by AI instead, with the offline parser as fallback.
            </p>
          </div>
        </aside>
      </div>

      <footer className="footer no-print">
        Built by{" "}
        <a href="https://creativesolutiondev.com">Jasmeet Saini</a> ·{" "}
        <a href="https://github.com/Creativedev009">GitHub</a> ·{" "}
        <a href="https://www.linkedin.com/in/jasmeet-saini-aa326320a">LinkedIn</a>
      </footer>
    </main>
  );
}
