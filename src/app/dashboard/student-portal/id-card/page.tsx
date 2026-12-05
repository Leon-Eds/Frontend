"use client";

import { idCardApi } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";
import { IdCardPreview } from "@/components/shared/IdCardPreview";

// Students see a watermarked preview; the school admin prints and issues the real card
export default function IDCardPage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in pb-10">
      <div>
        <h1 className="text-3xl font-bold text-[#053d26]">{t("sid.title")}</h1>
        <p className="text-gray-600 text-sm mt-1">{t("idc.my_card_hint")}</p>
      </div>

      <div className="bg-white rounded-[2rem] p-4 sm:p-8 border border-gray-100 shadow-sm">
        <IdCardPreview load={idCardApi.myPreview} alt={t("idc.my_card")} />
      </div>
    </div>
  );
}
