"use client";

import { Button } from "@/components/ui/button";
import { getMessages } from "@/i18n";

export default function ErrorPage({ retry }: { retry: () => void }) {
  const messages = getMessages();
  return (
    <section className="space-y-3 py-16 text-center">
      <h1 className="font-heading text-2xl font-semibold">{messages.error.title}</h1>
      <p className="text-muted-foreground">{messages.error.body}</p>
      <Button variant="outline" onClick={retry}>
        {messages.error.retry}
      </Button>
    </section>
  );
}
