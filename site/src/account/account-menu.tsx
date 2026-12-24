"use client";

import type { AccountLabels } from "@/account/account-menu.helpers";
import { AccountButton } from "@/account/account-menu.style";
import { useAccountMenu } from "@/account/use-account-menu";

export function AccountMenu({ labels }: { labels: AccountLabels }) {
  const { signedIn, busy, signIn, signOut } = useAccountMenu();
  return signedIn ? (
    <AccountButton onClick={signOut} disabled={busy}>
      {labels.signOut}
    </AccountButton>
  ) : (
    <AccountButton onClick={signIn} disabled={busy}>
      {labels.signIn}
    </AccountButton>
  );
}
