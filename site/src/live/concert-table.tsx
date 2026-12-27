import { Suspense } from "react";
import type { ListRow } from "@/list/rows";
import type { ToggleChoice } from "@/live/address.helpers";
import { ConcertPickers } from "@/live/concert-pickers";
import { CONCERT_TABLE } from "@/live/concerts.helpers";
import type { ConcertSummary } from "@/live/queries";
import type { PickerChoice } from "@/live/use-address-picker";
import { keptToWent } from "@/marks/went";
import { AddressScope } from "@/shared/address-scope";
import type { DateRange } from "@/shared/date-range";
import type { SearchParams } from "@/shared/urls";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import type { Carried, Narrow } from "@/show/show-table.helpers";

/** What a page tells its concert table: its links, texts and filters. */
export interface ConcertTableView<Row extends ConcertSummary> {
  carry: readonly string[];
  sortLabels: Record<"newest" | "oldest", string>;
  base: string;
  toRow: (row: Row, range: DateRange, carried: Carried) => ListRow;
  emptyText: string;
  narrow?: Narrow<Row>;
  pickers?: PickerChoice[];
  toggle?: ToggleChoice | null;
  /** The visitor's own concerts already, so no went-to filter. */
  ownOnly?: boolean;
}

/** A page's concerts as a table, newest first, with the page's pickers and the visitor's own
 * filter, and a pick's loading shown on the rows. */
export function ConcertTable<Row extends ConcertSummary>({
  searchParams,
  rows,
  view,
}: {
  searchParams: Promise<SearchParams>;
  rows: (carried: Carried) => Promise<Row[]>;
  view: ConcertTableView<Row>;
}) {
  return (
    <Suspense fallback={<ShowTableLoading />}>
      <AddressScope>
        <ShowTable
          filters={
            <ConcertPickers
              searchParams={searchParams}
              pickers={view.pickers}
              toggle={view.toggle}
              ownOnly={view.ownOnly}
            />
          }
          searchParams={searchParams}
          rows={(_range, carried) => rows(carried)}
          keep={view.ownOnly ? undefined : keptToWent}
          carry={view.carry}
          spec={CONCERT_TABLE}
          sortLabels={view.sortLabels}
          base={view.base}
          toRow={view.toRow}
          emptyText={view.emptyText}
          narrow={view.narrow}
        />
      </AddressScope>
    </Suspense>
  );
}
