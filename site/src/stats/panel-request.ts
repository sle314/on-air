import { plainId, searchParamsOf } from "@/shared/urls";
import { parseStatsQuery, type StatsQuery, statsParams } from "@/stats/stats-query";

/** What a highlights popover lists. Songs go by recording, which their airings are keyed by. */
export type PanelSubject =
  | { panel: "artist"; id: number }
  | { panel: "decade"; start: number }
  | { panel: "song"; rec: string }
  | { panel: "pair"; rec: string; with: string }
  | { panel: "alongside"; rec: string }
  /** The episodes of a song's longest run in a row. */
  | { panel: "streak"; rec: string }
  /** The episodes a song opened or closed. */
  | { panel: "end"; rec: string; side: EpisodeEnd }
  /** The episodes where `rec` aired straight before `with`. */
  | { panel: "turn"; rec: string; with: string }
  /** The episodes of a year that the picked artist's or song's airings aired in. */
  | { panel: "year"; year: number }
  /** The songs of one country, genre or label. */
  | { panel: "share"; of: ShareField; name: string }
  /** The songs aired for the first time in a month, "2026-01". */
  | { panel: "month"; month: string }
  /** The songs aired in a year, with their age then. */
  | { panel: "age"; year: number }
  /** An episode's songs, with their release years or countries. */
  | { panel: "spread"; id: number; of: SpreadField };

export const EPISODE_ENDS = ["opened", "closed"] as const;
export type EpisodeEnd = (typeof EPISODE_ENDS)[number];

export const SHARE_FIELDS = ["country", "genre", "label"] as const;
export type ShareField = (typeof SHARE_FIELDS)[number];

export const SPREAD_FIELDS = ["years", "countries"] as const;
export type SpreadField = (typeof SPREAD_FIELDS)[number];

export interface PanelRequest {
  subject: PanelSubject;
  /** The stats query of the page the popover is on. */
  query: StatsQuery;
}

const YEAR = /^\d{1,4}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const oneOf = <T extends string>(known: readonly T[], value: string | null): T | null =>
  known.find((each) => each === value) ?? null;

/** The request a panel address names, or null when it names none. */
export function parsePanelRequest(panel: string, search: URLSearchParams): PanelRequest | null {
  const subject = subjectOf(panel, search);
  const query = parseStatsQuery(searchParamsOf(search));
  return subject && query.show ? { subject, query } : null;
}

/** The query string every panel of a page shares, as the page's own address carries it. */
export const panelBase = (query: StatsQuery) => statsParams(query).toString();

/** The address `parsePanelRequest` reads a popover's request from. */
export function panelUrl(base: string, subject: PanelSubject): string {
  const search = new URLSearchParams(base);
  for (const [name, value] of subjectParams(subject)) search.append(name, value);
  return `/api/highlights/${subject.panel}?${search}`;
}

/** Named apart from the stats query's fields, which share the address: a focused song's page
 * already carries `song`. */
function subjectParams(subject: PanelSubject): [string, string][] {
  switch (subject.panel) {
    case "artist":
      return [["id", String(subject.id)]];
    case "decade":
      return [["start", String(subject.start)]];
    case "song":
    case "alongside":
    case "streak":
      return [["rec", subject.rec]];
    case "pair":
    case "turn":
      return [
        ["rec", subject.rec],
        ["with", subject.with],
      ];
    case "end":
      return [
        ["rec", subject.rec],
        ["side", subject.side],
      ];
    case "year":
    case "age":
      return [["year", String(subject.year)]];
    case "share":
      return [
        ["of", subject.of],
        ["name", subject.name],
      ];
    case "month":
      return [["month", subject.month]];
    case "spread":
      return [
        ["id", String(subject.id)],
        ["of", subject.of],
      ];
  }
}

function subjectOf(panel: string, search: URLSearchParams): PanelSubject | null {
  const rec = search.get("rec") || null;
  switch (panel) {
    case "artist": {
      const id = plainId(search.get("id") ?? "");
      return id === null ? null : { panel, id };
    }
    case "decade": {
      const start = search.get("start") ?? "";
      return YEAR.test(start) && Number(start) % 10 === 0 ? { panel, start: Number(start) } : null;
    }
    case "song":
    case "alongside":
    case "streak":
      return rec ? { panel, rec } : null;
    case "pair":
    case "turn": {
      const other = search.get("with") || null;
      return rec && other ? { panel, rec, with: other } : null;
    }
    case "end": {
      const side = oneOf(EPISODE_ENDS, search.get("side"));
      return rec && side ? { panel, rec, side } : null;
    }
    case "year":
    case "age": {
      const year = search.get("year") ?? "";
      return YEAR.test(year) ? { panel, year: Number(year) } : null;
    }
    case "share": {
      const of = oneOf(SHARE_FIELDS, search.get("of"));
      const name = search.get("name") || null;
      return of && name ? { panel, of, name } : null;
    }
    case "month": {
      const month = search.get("month") ?? "";
      return MONTH.test(month) ? { panel, month } : null;
    }
    case "spread": {
      const id = plainId(search.get("id") ?? "");
      const of = oneOf(SPREAD_FIELDS, search.get("of"));
      return id !== null && of ? { panel, id, of } : null;
    }
    default:
      return null;
  }
}
