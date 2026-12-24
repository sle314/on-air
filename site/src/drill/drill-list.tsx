"use client";

import { useTranslations } from "next-intl";
import type { Children } from "@/drill/children";
import { childLimit, openedView } from "@/drill/drill-list.helpers";
import {
  DisclosureButton,
  DisclosureChevron,
  DisclosureGutter,
  DrillPanel,
  DrillRowBody,
  DrillRowLine,
  DrillRows,
  OpenedNote,
  ShowAllButton,
  SpinnerGutter,
} from "@/drill/drill-list.style";
import { useDrillList, useDrillRow } from "@/drill/use-drill-list";
import { FavoritesLoadError } from "@/favorites/favorites-load-error";
import { RowView } from "@/list/row-view";
import type { ListRow, NodeKind } from "@/list/rows";
import { LoadFailed } from "@/loading/load-failed";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { Spinner } from "@/loading/spinner";
import { MarksLoadError } from "@/marks/marks-load-error";

/** A list whose rows open in place to show what is under them, e.g. an artist's songs. */
export function DrillList({
  rows,
  start = 1,
  numbered = true,
  above = [],
  nested = false,
  limit,
  under,
}: {
  rows: ListRow[];
  start?: number;
  numbered?: boolean;
  /** The kinds already shown above this list, by its page or by open rows, outermost first. */
  above?: readonly NodeKind[];
  /** Whether this list is inside an opened row. */
  nested?: boolean;
  /** Rows shown until the rest are asked for. */
  limit?: number;
  /** The title of the row these rows are under, to name the button that shows the rest. */
  under?: string;
}) {
  const t = useTranslations("drill");
  const {
    listRef,
    items,
    rankDigits,
    gutter,
    truncated,
    total,
    loadsMarks,
    loadsFavorites,
    showAll,
  } = useDrillList({
    rows,
    start,
    numbered,
    above,
    limit,
  });
  return (
    <div ref={listRef}>
      {loadsMarks && <MarksLoadError />}
      {loadsFavorites && <FavoritesLoadError />}
      <DrillRows numbered={numbered} start={start}>
        {items.map(({ row, rank }) => (
          <DrillRow
            key={row.key}
            row={row}
            rank={rank}
            rankDigits={rankDigits}
            above={above}
            nested={nested}
            gutter={gutter}
          />
        ))}
      </DrillRows>
      {truncated && (
        <ShowAllButton
          label={under && t("showAllUnder", { count: total, title: under })}
          onClick={showAll}
        >
          {t("showAll", { count: total })}
        </ShowAllButton>
      )}
    </div>
  );
}

function DrillRow({
  row,
  rank,
  rankDigits,
  above,
  nested,
  gutter,
}: {
  row: ListRow;
  rank?: number;
  rankDigits: number;
  above: readonly NodeKind[];
  nested: boolean;
  gutter: boolean;
}) {
  const t = useTranslations("drill");
  const {
    itemRef,
    disclosureRef,
    node,
    open,
    panelId,
    controls,
    toggle,
    retry,
    loading,
    failed,
    retryTakesFocus,
    opened,
    openedAbove,
  } = useDrillRow(row, above);
  return (
    <li ref={itemRef}>
      <DrillRowLine>
        {node ? (
          <DisclosureButton
            ref={disclosureRef}
            onClick={toggle}
            expanded={open}
            controls={controls}
            label={t("toggle", { title: row.title })}
          >
            <DisclosureChevron open={open} />
          </DisclosureButton>
        ) : (
          gutter && <DisclosureGutter />
        )}
        <DrillRowBody>
          <RowView row={row} rank={rank} rankDigits={rankDigits} />
        </DrillRowBody>
        {/* Mounted before loading starts: screen readers announce a status that changes. */}
        {node ? <Spinner active={loading} gapAfter /> : gutter && <SpinnerGutter />}
      </DrillRowLine>
      {open && node && (
        <DrillPanel id={panelId} busy={loading} nested={nested}>
          {loading && <SkeletonGrid rows={3} variant="line" paddedY />}
          {failed && <LoadFailed onRetry={retry} takeFocus={retryTakesFocus} />}
          {opened && (
            <Opened
              result={opened}
              above={openedAbove}
              under={row.title}
              limit={childLimit(node.kind)}
            />
          )}
        </DrillPanel>
      )}
    </li>
  );
}

function Opened({
  result,
  above,
  under,
  limit,
}: {
  result: Children;
  above: readonly NodeKind[];
  under: string;
  limit: number | undefined;
}) {
  const { note, rows, empty } = openedView(result);
  return (
    <>
      {note && <OpenedNote>{note}</OpenedNote>}
      {rows ? (
        <DrillList rows={rows} numbered={false} above={above} nested limit={limit} under={under} />
      ) : (
        empty && <OpenedNote>{empty}</OpenedNote>
      )}
    </>
  );
}
