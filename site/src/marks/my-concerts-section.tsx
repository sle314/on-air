import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import { AddressPicker } from "@/live/address-picker";
import { BandListCard } from "@/live/band-list-card";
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
import { Bars } from "@/stats/highlight-charts";
import { Card, Glance } from "@/stats/highlight-layout";
import type { HighlightText } from "@/stats/highlight-lists.helpers";

/** The signed-in visitor's concerts of one band and what they heard there; read per visitor,
 * never cached. */
export async function MyConcertsSection({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [t, tc, th, mine] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    getTranslations("highlights"),
    searchParams.then(myConcerts),
  ]);
  if (!mine) return <SignInPrompt text={t("myConcerts.signIn")} label={t("account.signIn")} />;
  const view = myConcertsView({ mine, t, tc });
  return (
    <MyConcertsBox>
      <RefreshOnMarks focusIds={FOCUS_AFTER_UNMARK} />
      {view.years && <BandListCard list={view.years} />}
      {view.band === null ? (
        <ListNote>{view.emptyText}</ListNote>
      ) : view.band.picker ? (
        <AddressPicker
          param={view.band.picker.param}
          label={view.band.picker.label}
          picked={view.band.picker.picked}
          options={view.band.picker.options}
        >
          <MarkedBandPart band={view.band} t={th} />
        </AddressPicker>
      ) : (
        <MarkedBandPart band={view.band} t={th} />
      )}
      <AddConcertsLink href={view.add.href}>{view.add.text}</AddConcertsLink>
      <DeleteAccount labels={view.deleteLabels} />
    </MyConcertsBox>
  );
}

function MarkedBandPart({ band, t }: { band: MarkedBandView; t: HighlightText }) {
  return (
    <>
      <SectionHeading>
        <NameLink href={band.href}>{band.name}</NameLink>
      </SectionHeading>
      <Glance
        title={band.glanceTitle}
        figures={band.figures}
        beside={
          band.years && (
            <Card title={band.years.title} note={band.years.note}>
              <Bars
                bars={band.years.bars}
                column={band.years.column}
                valueColumn={band.years.valueColumn}
                t={t}
              />
            </Card>
          )
        }
      />
      <section aria-labelledby={band.yours.headingId}>
        <SectionHeading id={band.yours.headingId}>{band.yours.title}</SectionHeading>
        <DrillList key={band.id} rows={band.yours.rows} numbered={false} limit={band.yours.shown} />
      </section>
      {band.noSetlists !== null ? (
        <ListNote>{band.noSetlists}</ListNote>
      ) : (
        <MyCards>
          {band.lists.map((list) => (
            <BandListCard key={list.key} list={list} />
          ))}
        </MyCards>
      )}
    </>
  );
}
