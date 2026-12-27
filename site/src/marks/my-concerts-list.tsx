import { getTranslations } from "next-intl/server";
import { ConcertTable } from "@/live/concert-table";
import { DeleteAccount } from "@/marks/delete-account";
import { myMarkedConcerts } from "@/marks/my-concerts";
import { FOCUS_AFTER_LIST_UNMARK, myConcertsListView } from "@/marks/my-concerts-list.helpers";
import { AddConcertsLink, MyConcertsListBox } from "@/marks/my-concerts-list.style";
import { RefreshOnSaves } from "@/marks/refresh-on-saves";
import { SignInPrompt } from "@/marks/sign-in-prompt";
import { ListNote } from "@/shared/list-page";
import type { SearchParams } from "@/shared/urls";

/** Every concert the signed-in visitor marked, of every band, with the concert table's
 * filters; read per visitor, never cached. */
export async function MyConcertsList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [t, tc, marked] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    myMarkedConcerts(),
  ]);
  if (!marked) return <SignInPrompt text={t("myConcerts.signIn")} label={t("account.signIn")} />;
  const view = myConcertsListView({ marked, t, tc });
  return (
    <MyConcertsListBox>
      <RefreshOnSaves of="marks" focusIds={FOCUS_AFTER_LIST_UNMARK} />
      {view.empty ? (
        <ListNote>{view.emptyText}</ListNote>
      ) : (
        <ConcertTable searchParams={searchParams} rows={view.rows} view={view.table} />
      )}
      <AddConcertsLink href={view.add.href}>{view.add.text}</AddConcertsLink>
      <DeleteAccount labels={view.deleteLabels} />
    </MyConcertsListBox>
  );
}
