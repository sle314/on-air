import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import {
  FIND_FAVORITES,
  FOCUS_AFTER_REMOVE,
  myFavoritesView,
} from "@/favorites/my-favorites-section.helpers";
import { FindLink, MyFavoritesBox } from "@/favorites/my-favorites-section.style";
import { RefreshOnFavorites } from "@/favorites/refresh-on-favorites";
import { DeleteAccount } from "@/marks/delete-account";
import { myFavorites } from "@/marks/my-favorites";
import { SignInPrompt } from "@/marks/sign-in-prompt";
import { ListNote } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";

/** The signed-in visitor's favorites, one list per kind; read per visitor, never cached. */
export async function MyFavoritesSection() {
  const [t, tc, lists] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    myFavorites(),
  ]);
  if (!lists) return <SignInPrompt text={t("favorites.signIn")} label={t("account.signIn")} />;
  const view = myFavoritesView(lists, t, tc);
  return (
    <MyFavoritesBox>
      <RefreshOnFavorites focusIds={FOCUS_AFTER_REMOVE} />
      {view.empty && (
        <ListNote>
          {t.rich("favorites.empty", {
            radio: (chunks) => <FindLink href={FIND_FAVORITES.radio}>{chunks}</FindLink>,
            live: (chunks) => <FindLink href={FIND_FAVORITES.live}>{chunks}</FindLink>,
          })}
        </ListNote>
      )}
      {view.sections.map((section) => (
        <section key={section.key} aria-labelledby={section.headingId}>
          <SectionHeading id={section.headingId}>{section.title}</SectionHeading>
          <DrillList rows={section.rows} numbered={false} />
        </section>
      ))}
      <DeleteAccount labels={view.deleteLabels} />
    </MyFavoritesBox>
  );
}
