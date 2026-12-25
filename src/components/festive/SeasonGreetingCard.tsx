"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Send } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { useFestive, useSchoolBrand } from "@/components/layout/useSchoolBrand";
import { festiveSeasonYear } from "@/lib/festive";

const listeners = new Set<() => void>();
const keyFor = (schoolId: string) => `leoned_season_card_${schoolId}_${festiveSeasonYear()}`;

/**
 * Festive season prompt on the school admin's dashboard: opens Broadcast hub with a ready-made
 * holiday message for parents. "Not now" hides it until next season.
 */
export default function SeasonGreetingCard() {
  const { t } = useLanguage();
  const festive = useFestive();
  const brand = useSchoolBrand();
  const schoolId = brand?.schoolId || "";
  const dismissed = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => !schoolId || localStorage.getItem(keyFor(schoolId)) === "1",
    () => true
  );

  if (!festive || dismissed) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(keyFor(schoolId), "1");
    } catch {}
    listeners.forEach((fn) => fn());
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-3xl border border-[#e4dccd] bg-[#fbf7f0] px-5 py-4 shadow-sm dark:border-white/10 dark:bg-[#1e1e1e]">
      <div className="flex min-w-0 flex-[1_1_22rem] items-center gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f8e6d3] text-[#8f4914]">
          <Send className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h3 className="font-extrabold text-gray-900 dark:text-white">{t("fes.card_title")}</h3>
          <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-300">{t("fes.card_desc")}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Link href="/dashboard/communications?template=season" className="rounded-xl bg-[#053d26] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#042c1b]">
          {t("fes.card_open")}
        </Link>
        <button type="button" onClick={dismiss} className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50">
          {t("fes.card_dismiss")}
        </button>
      </div>
    </div>
  );
}
