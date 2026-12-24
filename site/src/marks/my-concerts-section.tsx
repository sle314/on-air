import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import { AddressPicker } from "@/live/address-picker";
import { DeleteAccount } from "@/marks/delete-account";
import { myConcerts } from "@/marks/my-concerts";
import {
  FOCUS_AFTER_UNMARK,
  type MarkedBandView,
  myConcertsView,
} from "@/marks/my-concerts.helpers";
import {
  AddConcertsLink,
  MyCards,
  MyConcertsBox,
  NameLink,
} from "@/marks/my-concerts-section.style";
import { RefreshOnMarks } from "@/marks/refresh-on-marks";
import { SignInPrompt } from "@/marks/sign-in-prompt";
import { ListNote } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import type { SearchParams } from "@/shared/urls";
import { Card, Glance } from "@/stats/highlight-layout";
import { Entry, Ranked } from "@/stats/highlight-lists";

/** The signed-in visitor's concerts of one band and what they heard there; read per visitor,
 * never cached. */
export async function MyConcertsSection({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [t, tc, mine] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    searchParams.then(myConcerts),
  ]);
  if (!mine) return <SignInPrompt text={t("myConcerts.signIn")} label={t("account.signIn")} />;
  const view = myConcertsView({ mine, t, tc });
  return (
    <MyConcertsBox>
      <RefreshOnMarks focusIds={FOCUS_AFTER_UNMARK} />
      {view.band === null ? (
        <ListNote>{view.emptyText}</ListNote>
      ) : view.band.picker ? (
        <AddressPicker
          param={view.band.picker.param}
          label={view.band.picker.label}
          picked={view.band.picker.picked}
          options={view.band.picker.options}
        >
          <MarkedBandPart band={view.band} />
        </AddressPicker>
      ) : (
        <MarkedBandPart band={view.band} />
      )}
      <AddConcertsLink href={view.add.href}>{view.add.text}</AddConcertsLink>
      <DeleteAccount labels={view.deleteLabels} />
    </MyConcertsBox>
  );
}

function MarkedBandPart({ band }: { band: MarkedBandView }) {
  return (
    <>
      <SectionHeading>
        <NameLink href={band.href}>{band.name}</NameLink>
      </SectionHeading>
      <Glance title={band.glanceTitle} figures={band.figures} />
      <section aria-labelledby={band.yours.headingId}>
        <SectionHeading id={band.yours.headingId}>{band.yours.title}</SectionHeading>
        <DrillList key={band.id} rows={band.yours.rows} numbered={false} limit={band.yours.shown} />
      </section>
      {band.noSetlists !== null ? (
        <ListNote>{band.noSetlists}</ListNote>
      ) : (
        <MyCards>
          {band.lists.map((list) => (
            <Card key={list.key} title={list.title} note={list.note}>
              <Ranked>
                {list.entries.map((entry) => (
                  <Entry
                    key={entry.key}
                    name={
                      entry.href ? <NameLink href={entry.href}>{entry.name}</NameLink> : entry.name
                    }
                    value={entry.value}
                  />
                ))}
              </Ranked>
            </Card>
          ))}
        </MyCards>
      )}
    </>
  );
}
