import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";

const messages = getMessages();

export const metadata: Metadata = { title: messages.notFound.title };

export default function NotFound() {
  return (
    <section className="space-y-3 py-16 text-center">
      <h1 className="font-heading text-2xl font-semibold">{messages.notFound.title}</h1>
      <p className="text-muted-foreground">{messages.notFound.body}</p>
      <Link href="/" className="underline underline-offset-4">
        {messages.notFound.home}
      </Link>
    </section>
  );
}
