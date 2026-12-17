import { plainId, searchParamsOf } from "@/shared/urls";
import { parseStatsQuery, type StatsQuery, statsParams } from "@/stats/stats-query";

/** What a highlights popover lists. Songs go by recording, which their airings are keyed by. */
export type PanelSubject =
  | { panel: "artist"; id: number }
  | { panel: "decade"; start: number }
  | { panel: "song"; rec: string }
  | { panel: "pair"; rec: string; with: string }
  | { panel: "alongside"; rec: string };

export interface PanelRequest {
  subject: PanelSubject;
  /** The stats query of the page the popover is on. */
  query: StatsQuery;
}

const YEAR = /^\d{1,4}$/;

/** The request a panel address names, or null when it names none. */
export function parsePanelRequest(panel: string, search: URLSearchParams): PanelRequest | null {
  const subject = subjectOf(panel, search);
  const query = parseStatsQuery(searchParamsOf(search));
  return subject && query.show ? { subject, query } : null;
}

/** The query string every panel of a page shares, as the page's own address carries it. */
export const panelBase = (query: StatsQuery) => statsParams(query, "highlights").toString();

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
      return [["rec", subject.rec]];
    case "pair":
      return [
        ["rec", subject.rec],
        ["with", subject.with],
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
      return rec ? { panel, rec } : null;
    case "pair": {
      const other = search.get("with") || null;
      return rec && other ? { panel, rec, with: other } : null;
    }
    default:
      return null;
  }
}
