// The app's Home: the view you're on (For You, Following or Educational) with its menu,
// a line across, and the view under it (HomeView). The view you last chose is in a cookie,
// so it is drawn from the first frame — a refresh never shows For You and then switches.

import { cookies } from "next/headers";
import { getDictionary } from "@/i18n/dictionaries";
import { HomeView } from "@/components/app/home-view";

export default async function AppHome({ params }) {
  const { lang } = await params;
  const app = (await getDictionary(lang)).app;
  const view = (await cookies()).get("oneg-home-view")?.value;

  return <HomeView t={app.home} kinds={app.planner.kinds} lang={lang} initialView={view} />;
}
