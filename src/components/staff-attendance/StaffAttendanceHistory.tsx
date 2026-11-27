"use client";

import { useEffect, useState } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import type { StaffAttendanceHistory as History } from "@/lib/api";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import { staffStatusStyle, localDateStr, shiftDate, formatTime, formatDay } from "./status";

interface Props {
  /** Loads the history for a date range (inclusive, YYYY-MM-DD). */
  load: (from: string, to: string) => Promise<History>;
}

const RANGES = [
  { days: 7, label: "satt.range_7" },
  { days: 30, label: "satt.range_30" },
  { days: 90, label: "satt.range_90" },
] as const;

/** A staff member's attendance over a date range: totals on top, then day by day. */
export default function StaffAttendanceHistory({ load }: Props) {
  const { t, language } = useLanguage();
  const locale = localeFor(language);
  const [rangeDays, setRangeDays] = useState<number>(30);
  // The last loaded range; while it differs from the chosen range a new one is loading
  const [loaded, setLoaded] = useState<{ rangeDays: number; history?: History; error?: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const to = localDateStr();
    load(shiftDate(to, -(rangeDays - 1)), to).then(
      (history) => { if (!cancelled) setLoaded({ rangeDays, history }); },
      (err) => { if (!cancelled) setLoaded({ rangeDays, error: err instanceof Error ? err.message : "satt.load_failed" }); }
    );
    return () => { cancelled = true; };
  }, [load, rangeDays]);

  const isLoading = loaded?.rangeDays !== rangeDays;
  const history = loaded?.history ?? null;
  const error = loaded?.error ?? "";

  const totals = history?.totals;
  const stats = totals
    ? [
        { label: t("satt.rate"), value: totals.attendanceRate === null ? "—" : `${totals.attendanceRate}%`, tone: "text-[#053d26]" },
        { label: t("satt.st.Present"), value: totals.present, tone: "text-green-700" },
        { label: t("satt.st.Late"), value: totals.late, tone: "text-amber-700" },
        { label: t("satt.st.Absent"), value: totals.absent, tone: "text-red-600" },
        { label: t("satt.st.Excused"), value: totals.excused, tone: "text-blue-700" },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label={t("satt.range")} className="inline-flex gap-1 bg-gray-100 p-1 rounded-xl">
        {RANGES.map((range) => (
          <button
            key={range.days}
            role="radio"
            aria-checked={rangeDays === range.days}
            onClick={() => setRangeDays(range.days)}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${rangeDays === range.days ? "bg-white text-[#053d26] shadow-sm" : "text-gray-600 hover:text-gray-900"}`}
          >
            {t(range.label)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-[#053d26]" /></div>
      ) : error ? (
        <div className="flex items-center gap-3 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">
          <AlertCircle className="h-5 w-5 shrink-0" /> {t(error)}
        </div>
      ) : history && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {stats.map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-gray-100 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{stat.label}</p>
                <p className={`text-2xl font-black mt-1 ${stat.tone}`}>{stat.value}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500">{t("satt.working_days_note", { n: totals?.workingDays ?? 0 })}</p>

          <div className="rounded-2xl border border-gray-100 bg-white overflow-hidden">
            <ul className="divide-y divide-gray-50">
              {history.days.map((day) => {
                const style = staffStatusStyle[day.status];
                return (
                  <li key={day.date} className={`px-4 py-3 flex items-center justify-between gap-3 text-sm ${day.isWorkingDay ? "" : "bg-gray-50/60"}`}>
                    <div className="min-w-0">
                      <p className={`font-semibold ${day.isWorkingDay ? "text-gray-900" : "text-gray-400"}`}>{formatDay(day.date, locale)}</p>
                      {day.dayOffReason && <p className="text-xs text-gray-400 truncate">{day.dayOffReason}</p>}
                      {day.remarks && day.isWorkingDay && <p className="text-xs text-gray-500 truncate">{day.remarks}</p>}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {day.checkInAt && (
                        <span className="text-xs text-gray-500 tabular-nums">
                          {formatTime(day.checkInAt, locale)}{day.checkOutAt ? ` – ${formatTime(day.checkOutAt, locale)}` : ""}
                        </span>
                      )}
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${style.pill}`}>{t(style.label)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
