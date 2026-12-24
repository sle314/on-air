import type { Translate } from "@/i18n/index";

export interface AccountLabels {
  signIn: string;
  signOut: string;
  mine: string;
}

export function accountLabels(
  t: Translate<"account.signIn" | "account.signOut" | "account.mine">,
): AccountLabels {
  return { signIn: t("account.signIn"), signOut: t("account.signOut"), mine: t("account.mine") };
}
