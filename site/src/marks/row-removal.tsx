import { RowError } from "@/marks/row-error";
import { RowRemovalButton, RowRemovalIcon, RowRemovalText } from "@/marks/row-removal.style";

/** A row's button taking it off the visitor's own list, as Unmark or Remove, and why a press
 * didn't go through. */
export function RowRemoval({
  label,
  text,
  busy,
  error,
  onRemove,
}: {
  label: string;
  text: string;
  busy: boolean;
  error: string | null;
  onRemove: () => void;
}) {
  return (
    <>
      <RowRemovalButton label={label} busy={busy} onClick={onRemove}>
        <RowRemovalIcon />
        <RowRemovalText>{text}</RowRemovalText>
      </RowRemovalButton>
      {error && <RowError>{error}</RowError>}
    </>
  );
}
