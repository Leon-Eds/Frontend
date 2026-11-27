"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Loader2 } from "lucide-react";
import { staffAttendanceApi, StaffAttendanceHistory } from "@/lib/api";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import { staffStatusStyle, localDateStr, shiftDate, formatTime } from "./status";

/** A staff member's own attendance today and over the last 30 days, linking to their full record. */
export default function MyAttendanceCard() {
  const { t, language } = useLanguage();
  const locale = localeFor(language);
  const [history, setHistory] = useState<StaffAttendanceHistory | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const today = localDateStr();
    staffAttendanceApi.getMyHistory(shiftDate(today, -29), today).then(setHistory, () => setFailed(true));
  }, []);

  // Days come newest first, so the first is today
  const today = history?.days[0];
  const style = today ? staffStatusStyle[today.status] : null;
  const rate = history?.totals.attendanceRate;

  return (
    <section className="bg-white rounded-[2rem] shadow-sm border border-gray-100 p-5 flex flex-col sm:flex-row sm:items-center gap-4" aria-labelledby="my-attendance-card-title">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className="w-10 h-10 shrink-0 rounded-2xl bg-[#053d26]/10 text-[#053d26] flex items-center justify-center">
          <CalendarClock className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 id="my-attendance-card-title" className="font-bold text-gray-900">{t("satt.my_nav")}</h2>
          {failed ? (
            <p className="text-xs text-gray-500">{t("satt.load_failed")}</p>
          ) : !history ? (
            <Loader2 className="h-4 w-4 animate-spin text-gray-400 mt-1" />
          ) : (
            <p className="text-xs text-gray-500 flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
              <span>{t("satt.today")}:</span>
              {style && <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${style.pill}`}>{t(style.label)}</span>}
              {today?.checkInAt && <span className="tabular-nums">{t("satt.in")} {formatTime(today.checkInAt, locale)}</span>}
              {rate !== null && rate !== undefined && <span>· {t("satt.rate_30", { rate })}</span>}
            </p>
          )}
        </div>
      </div>
      <Link href="/dashboard/my-attendance" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#053d26] hover:underline shrink-0">
        {t("satt.view_record")} <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}
