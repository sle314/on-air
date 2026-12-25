import { getTranslations } from "next-intl/server";
import { TabLinks } from "@/shared/tab-links";
import { type RadioTab, radioTabsView } from "@/show/radio-tabs.helpers";

/** The tabs between the radio show list and the show stats. */
export async function RadioTabs({ open }: { open: RadioTab }) {
  const t = await getTranslations();
  return <TabLinks {...radioTabsView(open, t)} />;
}
