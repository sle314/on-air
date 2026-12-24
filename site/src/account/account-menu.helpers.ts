import type { Translate } from "@/i18n/index";

export interface AccountLabels {
  signIn: string;
  signOut: string;
}

export function accountLabels(t: Translate<"account.signIn" | "account.signOut">): AccountLabels {
  return { signIn: t("account.signIn"), signOut: t("account.signOut") };
}
