// Planner (the sidebar's Planner): appointments, check-ups, therapy, health programmes, medicines
// and meetings, for you and your family, on a calendar.

import { Suspense } from "react";
import { getDictionary } from "@/i18n/dictionaries";
import { PlannerPage } from "@/components/app/planner/planner-page";

export default async function Planner({ params }) {
  const { lang } = await params;
  const app = (await getDictionary(lang)).app;
  return (
    // the day and the view come from the address (useSearchParams), so it waits for them
    <Suspense>
      <PlannerPage t={app.planner} search={app.search} lang={lang} />
    </Suspense>
  );
}
