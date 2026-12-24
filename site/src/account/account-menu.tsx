"use client";

import { type AccountLabels, MY_CONCERTS } from "@/account/account-menu.helpers";
import { AccountButton, AccountLink, AccountLinks } from "@/account/account-menu.style";
import { useAccountMenu } from "@/account/use-account-menu";

export function AccountMenu({ labels }: { labels: AccountLabels }) {
  const { signedIn, busy, signIn, signOut } = useAccountMenu();
  return signedIn ? (
    <AccountLinks>
      <AccountLink href={MY_CONCERTS}>{labels.mine}</AccountLink>
      <AccountButton onClick={signOut} disabled={busy}>
        {labels.signOut}
      </AccountButton>
    </AccountLinks>
  ) : (
    <AccountButton onClick={signIn} disabled={busy}>
      {labels.signIn}
    </AccountButton>
  );
}
