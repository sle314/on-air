import type { Translate } from "@/i18n/index";

export interface DeleteAccountLabels {
  delete: string;
  warning: string;
  confirm: string;
  cancel: string;
  failed: string;
}

export type DeleteAccountText = Translate<`deleteAccount.${keyof DeleteAccountLabels}`>;

export function deleteAccountLabels(t: DeleteAccountText): DeleteAccountLabels {
  return {
    delete: t("deleteAccount.delete"),
    warning: t("deleteAccount.warning"),
    confirm: t("deleteAccount.confirm"),
    cancel: t("deleteAccount.cancel"),
    failed: t("deleteAccount.failed"),
  };
}
