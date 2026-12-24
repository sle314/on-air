"use client";

import {
  DeleteBox,
  DeleteButton,
  DeleteError,
  DeleteWarning,
  KeepButton,
} from "@/marks/delete-account.style";
import type { DeleteAccountLabels } from "@/marks/my-concerts.helpers";
import { useDeleteAccount } from "@/marks/use-delete-account";

/** Deletes the account and every mark, once asked twice. */
export function DeleteAccount({ labels }: { labels: DeleteAccountLabels }) {
  const { asking, busy, failed, ask, keep, confirm } = useDeleteAccount();
  return (
    <DeleteBox>
      {asking ? (
        <>
          <DeleteWarning>{labels.warning}</DeleteWarning>
          <DeleteButton onClick={confirm} disabled={busy}>
            {labels.confirm}
          </DeleteButton>
          <KeepButton onClick={keep} disabled={busy}>
            {labels.cancel}
          </KeepButton>
        </>
      ) : (
        <KeepButton onClick={ask}>{labels.delete}</KeepButton>
      )}
      {failed && <DeleteError>{labels.failed}</DeleteError>}
    </DeleteBox>
  );
}
