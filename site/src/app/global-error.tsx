"use client";

import { locale } from "@/i18n";
import messages from "../../messages/en.json";
import "./globals.css";

// Shown when the root layout itself fails, so without its translation provider: the text is
// read from the messages file directly.
const text = messages.error;

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang={locale}>
      <body className="bg-background text-foreground">
        <title>{text.title}</title>
        <main className="space-y-3 px-4 py-16 text-center">
          <h1 className="text-2xl font-semibold">{text.title}</h1>
          <p className="text-muted-foreground">{text.body}</p>
          <button type="button" className="underline" onClick={retry}>
            {text.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
