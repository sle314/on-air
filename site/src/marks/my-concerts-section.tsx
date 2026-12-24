import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import { DeleteAccount } from "@/marks/delete-account";
import { myConcerts } from "@/marks/my-concerts";
import { FOCUS_AFTER_UNMARK, myConcertsView } from "@/marks/my-concerts.helpers";
import {
  AddConcertsLink,
  EntryDetail,
  EntryLink,
  MyCards,
  MyConcertsBox,
} from "@/marks/my-concerts-section.style";
import { RefreshOnMarks } from "@/marks/refresh-on-marks";
import { SignInPrompt } from "@/marks/sign-in-prompt";
import { ListNote } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import { Card, Glance } from "@/stats/highlight-layout";
import { Entry, Ranked } from "@/stats/highlight-lists";

/** The signed-in visitor's concerts and what they heard there; read per visitor, never cached. */
export async function MyConcertsSection() {
  const [t, tc, mine] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    myConcerts(),
  ]);
  if (!mine) return <SignInPrompt text={t("myConcerts.signIn")} label={t("account.signIn")} />;
  const view = myConcertsView({ mine, t, tc });
  return (
    <MyConcertsBox>
      <RefreshOnMarks focusIds={FOCUS_AFTER_UNMARK} />
      {view.empty ? (
        <ListNote>{view.emptyText}</ListNote>
      ) : (
        <>
          <Glance title={view.glanceTitle} figures={view.figures} />
          <section aria-labelledby={view.yours.headingId}>
            <SectionHeading id={view.yours.headingId}>{view.yours.title}</SectionHeading>
            <DrillList rows={view.yours.rows} numbered={false} limit={view.yours.shown} />
          </section>
          <MyCards>
            {view.lists.map((list) => (
              <Card key={list.key} title={list.title} note={list.note}>
                <Ranked>
                  {list.entries.map((entry) => (
                    <Entry
                      key={entry.key}
                      name={
                        <>
                          {entry.href ? (
                            <EntryLink href={entry.href}>{entry.name}</EntryLink>
                          ) : (
                            entry.name
                          )}
                          {entry.detail && <EntryDetail>{entry.detail}</EntryDetail>}
                        </>
                      }
                      value={entry.value}
                    />
                  ))}
                </Ranked>
              </Card>
            ))}
          </MyCards>
        </>
      )}
      <AddConcertsLink href={view.add.href}>{view.add.text}</AddConcertsLink>
      <DeleteAccount labels={view.deleteLabels} />
    </MyConcertsBox>
  );
}
