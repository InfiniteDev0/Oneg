// Settings (profile menu → Settings, or you at the top → Profile): its own page in the main panel.

import { Suspense } from "react";
import { getDictionary } from "@/i18n/dictionaries";
import { SettingsPage } from "@/components/app/settings-page";

export default async function Settings({ params }) {
  const { lang } = await params;
  const app = (await getDictionary(lang)).app;
  return (
    // the section comes from the address (useSearchParams), so it waits for it
    <Suspense>
      <SettingsPage t={app} lang={lang} />
    </Suspense>
  );
}
