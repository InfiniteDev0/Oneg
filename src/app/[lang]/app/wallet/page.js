// Wallet (the sidebar's Wallet): the Oneg Health Care Wallet — a demo until payments are connected.

import { getDictionary } from "@/i18n/dictionaries";
import { WalletPage } from "@/components/app/wallet/wallet-page";

export default async function Wallet({ params }) {
  const { lang } = await params;
  const app = (await getDictionary(lang)).app;
  return <WalletPage w={app.wallet} lang={lang} />;
}
