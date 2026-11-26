// Collections (More → Collections): your doctors, hospitals, universities, books, courses and
// Educational topics, kept in one place.

import { getDictionary } from "@/i18n/dictionaries";
import { CollectionsPage } from "@/components/app/collections-page";

export default async function Collections({ params }) {
  const { lang } = await params;
  const app = (await getDictionary(lang)).app;
  return <CollectionsPage t={app.collections} planner={app.planner} search={app.search} edu={app.home.edu} lang={lang} />;
}
