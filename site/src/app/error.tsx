"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  const t = useTranslations("error");
  return (
    <section className="space-y-3 py-16 text-center">
      <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
      <p className="text-muted-foreground">{t("body")}</p>
      <Button variant="outline" onClick={retry}>
        {t("retry")}
      </Button>
    </section>
  );
}
