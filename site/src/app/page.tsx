import { getMessages } from "@/i18n";

export default function Home() {
  const messages = getMessages();
  return (
    <section className="space-y-4">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">{messages.home.title}</h1>
      <p className="text-muted-foreground">{messages.home.empty}</p>
    </section>
  );
}
