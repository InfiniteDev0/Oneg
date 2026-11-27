// The app's Home: the view you're on (Your Health or Educational) with its menu,
// a line across, and the view under it (HomeView).

import { getDictionary } from "@/i18n/dictionaries";
import { HomeView } from "@/components/app/home-view";

export default async function AppHome({ params }) {
  const { lang } = await params;
  const app = (await getDictionary(lang)).app;

  return <HomeView t={app.home} kinds={app.planner.kinds} lang={lang} />;
}
