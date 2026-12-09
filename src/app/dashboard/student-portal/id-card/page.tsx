"use client";

import { idCardApi } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";
import { IdCardPreview } from "@/components/shared/IdCardPreview";
import PageHeader from "@/components/layout/PageHeader";
import { CreditCard } from "lucide-react";

// Students see a watermarked preview; the school admin prints and issues the real card
export default function IDCardPage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in pb-10">
      <PageHeader
        icon={CreditCard}
        title={t("sid.title")}
        subtitle={t("idc.my_card_hint")}
      />

      <div className="bg-white rounded-[2rem] p-4 sm:p-8 border border-gray-100 shadow-sm">
        <IdCardPreview load={idCardApi.myPreview} alt={t("idc.my_card")} />
      </div>
    </div>
  );
}
