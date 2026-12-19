import { useTranslations } from "next-intl";
import { spinnerView } from "@/loading/spinner.helpers";
import { SpinnerIcon, SpinnerLabel, SpinnerStatus } from "@/loading/spinner.style";

/** Shows that an action is under way. Keep it mounted and toggle `active`: screen readers
 * announce a status region's changes, not one that appears with its text already in it. */
export function Spinner({
  active = true,
  label,
  gapAfter,
  muted,
}: {
  active?: boolean;
  label?: string;
  gapAfter?: boolean;
  muted?: boolean;
}) {
  const t = useTranslations("status");
  const view = spinnerView({ active, label }, t);
  return (
    <SpinnerStatus>
      {active && <SpinnerIcon gapAfter={gapAfter} muted={muted} />}
      <SpinnerLabel>{view.text}</SpinnerLabel>
    </SpinnerStatus>
  );
}
