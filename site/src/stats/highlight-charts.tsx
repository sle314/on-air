import { type Bar, barsView, sharesView } from "@/stats/highlight-charts.helpers";
import {
  BarColumns,
  BarFill,
  BarLabel,
  BarsTable,
  BarTrack,
  BarValue,
  QuietBar,
  ShareBar,
  ShareName,
  ShareSegment,
  SharesStack,
  Swatch,
} from "@/stats/highlight-charts.style";
import { Entry, Ranked } from "@/stats/highlight-lists";
import type { HighlightText, Opened } from "@/stats/highlight-lists.helpers";
import type { Share } from "@/stats/highlights";
import { PanelDetails } from "@/stats/panel-details";

/** One bar split by share, the largest few in colour, above the list naming them. */
export function Shares({
  shares,
  opens,
  t,
}: {
  shares: Share[];
  /** What each share's value opens: its songs. */
  opens?: (share: Share) => Opened;
  t: HighlightText;
}) {
  const view = sharesView(shares, t, opens);
  return (
    <SharesStack>
      <ShareBar>
        {view.segments.map((segment) => (
          <ShareSegment
            key={segment.key}
            series={segment.series}
            title={segment.title}
            width={segment.width}
          />
        ))}
      </ShareBar>
      <Ranked>
        {view.entries.map((entry) => (
          <Entry
            key={entry.name}
            name={
              <ShareName>
                <Swatch series={entry.series} />
                <span>{entry.name}</span>
              </ShareName>
            }
            value={entry.value}
            opens={entry.opens}
          />
        ))}
      </Ranked>
    </SharesStack>
  );
}

/** Bars, their height their value, of airings unless `valueColumn` names another; the table
 * beside them is for screen readers. */
export function Bars({
  bars,
  column,
  valueColumn,
  t,
}: {
  bars: Bar[];
  column: string;
  valueColumn?: string;
  t: HighlightText;
}) {
  const drawn = barsView(bars);
  return (
    <>
      <BarColumns>
        {drawn.map((bar) =>
          bar.opens ? (
            <PanelDetails
              key={bar.key}
              trigger={<BarShape height={bar.height} short={bar.short} shown={bar.shown} />}
              title={bar.opens.title}
              subject={bar.opens.subject}
              label={bar.title}
              bar
            />
          ) : (
            <QuietBar key={bar.key} title={bar.title}>
              <BarShape height={bar.height} short={bar.short} shown={bar.shown} />
            </QuietBar>
          ),
        )}
      </BarColumns>
      <BarsTable>
        <thead>
          <tr>
            <th>{column}</th>
            <th>{valueColumn ?? t("airingsColumn")}</th>
          </tr>
        </thead>
        <tbody>
          {drawn.map((bar) => (
            <tr key={bar.key}>
              <td>{bar.name}</td>
              <td>{bar.value}</td>
            </tr>
          ))}
        </tbody>
      </BarsTable>
    </>
  );
}

function BarShape({
  height,
  short,
  shown,
}: {
  height: string;
  short: string;
  shown: string | null;
}) {
  return (
    <>
      {shown !== null && <BarValue>{shown}</BarValue>}
      <BarTrack>
        <BarFill height={height} />
      </BarTrack>
      <BarLabel>{short}</BarLabel>
    </>
  );
}
