"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, CalendarCheck } from "lucide-react";
import { idCardApi, staffAttendanceApi } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";
import StaffAttendanceHistory from "@/components/staff-attendance/StaffAttendanceHistory";
import { IdCardPreviewModal } from "@/components/shared/IdCardPreview";
import PageHeader from "@/components/layout/PageHeader";

/** A teacher's, bursar's or attendance officer's own attendance record. */
export default function MyAttendancePage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [showCard, setShowCard] = useState(false);
  const load = useCallback((from: string, to: string) => staffAttendanceApi.getMyHistory(from, to), []);

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <PageHeader
        icon={CalendarCheck}
        title={t("satt.my_nav")}
        subtitle={t("satt.my_subtitle")}
        back={{ label: t("satt.back"), onClick: () => router.back() }}
        actions={
          <>
            <button
              onClick={() => setShowCard(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-gray-200 bg-white font-bold text-gray-700 hover:bg-gray-50"
            >
              <CreditCard className="h-4 w-4" />
              {t("satt.my_card")}
            </button>
          </>
        }
      />
      <StaffAttendanceHistory load={load} />
      {showCard && <IdCardPreviewModal title={t("idc.my_card")} load={idCardApi.myPreview} onClose={() => setShowCard(false)} />}
    </div>
  );
}
