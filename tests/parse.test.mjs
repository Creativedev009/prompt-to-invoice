import { test } from "node:test";
import assert from "node:assert/strict";
import { parseInvoicePrompt } from "../lib/parse.js";

const today = new Date(2026, 0, 1); // 1 Jan 2026, fixed for date maths

test("headline example: client, two items, tax, due in days", () => {
  const inv = parseInvoicePrompt(
    "Invoice Acme Studio $1,200 for website design and $300 for hosting, 18% tax, due in 14 days",
    { today }
  );
  assert.equal(inv.clientName, "Acme Studio");
  assert.equal(inv.currency, "USD");
  assert.deepEqual(inv.items, [
    { description: "Website design", quantity: 1, rate: 1200 },
    { description: "Hosting", quantity: 1, rate: 300 },
  ]);
  assert.equal(inv.taxRate, 18);
  assert.equal(inv.issueDate, "2026-01-01");
  assert.equal(inv.dueDate, "2026-01-15");
});

test("rupees, GST wording and bill-for phrasing", () => {
  const inv = parseInvoicePrompt(
    "Bill Bright Dental ₹45,000 for website redesign, ₹6,000 for monthly maintenance, 18% GST, due in 7 days",
    { today }
  );
  assert.equal(inv.clientName, "Bright Dental");
  assert.equal(inv.currency, "INR");
  assert.equal(inv.items.length, 2);
  assert.equal(inv.items[0].rate, 45000);
  assert.equal(inv.taxRate, 18);
  assert.equal(inv.dueDate, "2026-01-08");
});

test("hourly quantity, percent discount and net terms", () => {
  const inv = parseInvoicePrompt(
    "Invoice Sarah Lee for 3 hours of consulting at $150 per hour and $200 for travel, 10% discount, net 30",
    { today }
  );
  assert.equal(inv.clientName, "Sarah Lee");
  assert.deepEqual(inv.items[0], { description: "Consulting", quantity: 3, rate: 150 });
  assert.equal(inv.items[1].rate, 200);
  assert.equal(inv.discountType, "percent");
  assert.equal(inv.discountValue, 10);
  assert.equal(inv.dueDate, "2026-01-31");
});

test("pounds and a named due date", () => {
  const inv = parseInvoicePrompt(
    "Invoice to Northwind Cafe £850 for menu design, due 15 Jan",
    { today }
  );
  assert.equal(inv.clientName, "Northwind Cafe");
  assert.equal(inv.currency, "GBP");
  assert.equal(inv.items[0].rate, 850);
  assert.equal(inv.dueDate, "2026-01-15");
});

test("euros by word, fixed discount, invoice number", () => {
  const inv = parseInvoicePrompt(
    "Invoice Muller GmbH 900 euros for landing page, discount €50, invoice INV-2041, due tomorrow",
    { today }
  );
  assert.equal(inv.currency, "EUR");
  assert.equal(inv.items.length, 1);
  assert.equal(inv.items[0].rate, 900);
  assert.equal(inv.discountType, "fixed");
  assert.equal(inv.discountValue, 50);
  assert.equal(inv.invoiceNumber, "INV-2041");
  assert.equal(inv.dueDate, "2026-01-02");
});

test("quantity multiplier with line total derives the rate", () => {
  const inv = parseInvoicePrompt(
    "Invoice Acme Studio for logo concepts x2 $500, due in 2 weeks",
    { today }
  );
  assert.deepEqual(inv.items[0], { description: "Logo concepts", quantity: 2, rate: 250 });
  assert.equal(inv.dueDate, "2026-01-15");
});

test("no amount keeps the description with a zero rate", () => {
  const inv = parseInvoicePrompt("Invoice Acme Studio for brand identity work", { today });
  assert.equal(inv.clientName, "Acme Studio");
  assert.equal(inv.items.length, 1);
  assert.equal(inv.items[0].rate, 0);
  assert.match(inv.items[0].description, /brand identity/i);
});

test("bare named date in December rolls into next year", () => {
  const inv = parseInvoicePrompt("Invoice Acme Studio $100 for hosting, due 15 Jan", {
    today: new Date(2026, 11, 20),
  });
  assert.equal(inv.dueDate, "2027-01-15");
});

test("empty prompt still returns a usable draft", () => {
  const inv = parseInvoicePrompt("", { today });
  assert.equal(inv.currency, "USD");
  assert.equal(inv.items.length, 1);
  assert.equal(inv.dueDate, "2026-01-15");
});
