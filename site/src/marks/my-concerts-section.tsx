import { getTranslations } from "next-intl/server";
import { DeleteAccount } from "@/marks/delete-account";
import { myConcerts } from "@/marks/my-concerts";
import { myConcertsView } from "@/marks/my-concerts.helpers";
import { EntryDetail, EntryLink, MyCards, MyConcertsBox } from "@/marks/my-concerts-section.style";
import { SignInPrompt } from "@/marks/sign-in-prompt";
import { ListNote } from "@/shared/list-page";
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
  if (view.empty) {
    return (
      <MyConcertsBox>
        <ListNote>{view.emptyText}</ListNote>
        <DeleteAccount labels={view.deleteLabels} />
      </MyConcertsBox>
    );
  }
  return (
    <MyConcertsBox>
      <Glance title={view.glanceTitle} figures={view.figures} />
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
      <DeleteAccount labels={view.deleteLabels} />
    </MyConcertsBox>
  );
}
