import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Prompt to Invoice - one sentence in, clean invoice out",
  description:
    "Type one sentence and get a clean, editable invoice you can print or save as PDF. Works offline with a built-in parser, optional Anthropic AI mode. Built by Jasmeet Saini.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
