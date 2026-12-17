import { webUrl } from "@/shared/urls";

export const outLinkView = (href: string | null) => ({
  safeHref: href ? webUrl(href) : undefined,
});
