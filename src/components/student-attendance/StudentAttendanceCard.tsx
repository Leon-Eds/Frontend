"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ClipboardCheck, Loader2 } from "lucide-react";
import { attendanceApi, DailyAttendanceSummary } from "@/lib/api";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import { localDateStr } from "@/components/staff-attendance/status";

/** Classes shown before "open the full sheet". */
const PREVIEW_CLASSES = 5;

/** Today's student attendance at a glance, linking to the full student attendance sheet. */
export default function StudentAttendanceCard() {
  const { t, language } = useLanguage();
  const [summary, setSummary] = useState<DailyAttendanceSummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    attendanceApi.getDailySummary(localDateStr()).then(setSummary, () => setFailed(true));
  }, []);

  const unmarked = summary
    ? summary.overallTotalStudents - summary.overallPresentCount - summary.overallAbsentCount - summary.overallLateCount
    : 0;
  const counts = summary
    ? [
        { label: t("satt.st.Present"), value: summary.overallPresentCount, tone: "text-green-700" },
        { label: t("satt.st.Late"), value: summary.overallLateCount, tone: "text-amber-700" },
        { label: t("satt.st.Absent"), value: summary.overallAbsentCount, tone: "text-red-600" },
        { label: t("stuatt.unmarked"), value: Math.max(0, unmarked), tone: "text-gray-700" },
      ]
    : [];
  // Only classes that have students, in the backend's order (by name)
  const classes = summary?.classes.filter((c) => c.totalStudents > 0) || [];

  return (
    <section className="bg-white rounded-[2rem] shadow-sm border border-gray-100 p-6" aria-labelledby="student-attendance-card-title">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#053d26]/10 text-[#053d26] flex items-center justify-center">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 id="student-attendance-card-title" className="font-bold text-gray-900">{t("stuatt.card_title")}</h2>
            <p className="text-xs text-gray-500">
              {new Date().toLocaleDateString(localeFor(language), { weekday: "long", day: "numeric", month: "long" })}
              {summary && summary.overallTotalStudents > 0 && <> · {t("stuatt.rate_today", { rate: summary.overallAttendancePercentage })}</>}
            </p>
          </div>
        </div>
        <Link href="/dashboard/student-attendance" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#053d26] hover:underline shrink-0">
          {t("satt.open_sheet")} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {failed ? (
        <p className="text-sm text-gray-500">{t("stuatt.load_failed")}</p>
      ) : !summary ? (
        <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-[#053d26]" /></div>
      ) : classes.length === 0 ? (
        <p className="text-sm text-gray-500">{t("stuatt.no_classes")}</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,14rem)_1fr] gap-5">
          <div className="grid grid-cols-4 lg:grid-cols-2 gap-2 content-start">
            {counts.map((count) => (
              <div key={count.label} className="rounded-xl bg-gray-50 px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500 truncate">{count.label}</p>
                <p className={`text-xl font-black ${count.tone}`}>{count.value}</p>
              </div>
            ))}
          </div>
          <ul className="divide-y divide-gray-50 rounded-xl border border-gray-100">
            {classes.slice(0, PREVIEW_CLASSES).map((c) => (
              <li key={c.classId} className="px-3 py-2 flex items-center gap-3 text-sm">
                <span className="font-semibold text-gray-900 w-24 truncate">{c.className}</span>
                <span className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden" aria-hidden="true">
                  <span className="block h-full bg-[#20c997]" style={{ width: `${c.attendancePercentage}%` }} />
                </span>
                <span className="text-xs text-gray-600 tabular-nums w-10 text-right">{c.attendancePercentage}%</span>
                <span className="text-xs text-gray-400 w-28 text-right truncate">
                  {c.markedCount === 0 ? t("stuatt.not_taken") : c.unmarkedCount > 0 ? t("stuatt.n_unmarked", { n: c.unmarkedCount }) : t("stuatt.all_marked")}
                </span>
              </li>
            ))}
            {classes.length > PREVIEW_CLASSES && (
              <li className="px-3 py-2 text-xs">
                <Link href="/dashboard/student-attendance" className="font-semibold text-[#053d26] hover:underline">
                  {t("stuatt.more_classes", { n: classes.length - PREVIEW_CLASSES })}
                </Link>
              </li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}
