import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { RootBody, RootHtml, RootMain } from "@/layout/root.style";
import { SiteFooter } from "@/layout/site-footer";
import { SiteHeader } from "@/layout/site-header";
import { themeScript } from "@/layout/theme";
import { siteShareImages } from "@/seo/share-image";
import { imageBase } from "@/shared/canonical";
import "./globals.css";

const sans = Geist({ variable: "--font-sans", subsets: ["latin", "latin-ext"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("site");
  return {
    metadataBase: imageBase,
    title: { default: t("name"), template: `%s · ${t("name")}` },
    description: t("description"),
    openGraph: {
      siteName: t("name"),
      type: "website",
      description: t("description"),
      images: siteShareImages(t("name")),
    },
    twitter: { card: "summary_large_image", images: siteShareImages(t("name")) },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { status, error, drill, marks, favorites } = await getMessages();
  return (
    <RootHtml sans={sans} mono={mono}>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant script, no user input */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <RootBody>
        <NextIntlClientProvider messages={{ status, error, drill, marks, favorites }}>
          <SiteHeader />
          <RootMain>{children}</RootMain>
          <SiteFooter />
        </NextIntlClientProvider>
      </RootBody>
    </RootHtml>
  );
}
