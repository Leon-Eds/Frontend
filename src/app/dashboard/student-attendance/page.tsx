"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
import { attendanceApi, DailyAttendanceSummary, ClassAttendanceSheet } from "@/lib/api";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import { localDateStr, shiftDate, formatTime } from "@/components/staff-attendance/status";

const studentStatusPill: Record<string, { label: string; pill: string }> = {
  Present: { label: "satt.st.Present", pill: "bg-green-100 text-green-800" },
  Late: { label: "satt.st.Late", pill: "bg-amber-100 text-amber-800" },
  Absent: { label: "satt.st.Absent", pill: "bg-red-100 text-red-700" },
  Unmarked: { label: "stuatt.unmarked", pill: "bg-gray-100 text-gray-600" },
};

/** School-wide student attendance for a day, class by class, opened from the Students page. */
export default function StudentAttendancePage() {
  const { t, language } = useLanguage();
  const locale = localeFor(language);
  const [date, setDate] = useState(localDateStr());
  // The last loaded summary and its date; while that differs from `date` a new one is loading
  const [loaded, setLoaded] = useState<{ date: string; summary?: DailyAttendanceSummary; error?: string } | null>(null);
  const latestDate = useRef(date);
  const [search, setSearch] = useState("");
  const [openClassId, setOpenClassId] = useState<string | null>(null);
  // Class sheets already fetched for the current date, by class
  const [sheets, setSheets] = useState<Record<string, ClassAttendanceSheet | "loading" | "error">>({});

  const loadSummary = useCallback((forDate: string) => {
    latestDate.current = forDate;
    return attendanceApi.getDailySummary(forDate).then(
      (summary) => { if (latestDate.current === forDate) setLoaded({ date: forDate, summary }); },
      (err) => { if (latestDate.current === forDate) setLoaded({ date: forDate, error: err instanceof Error ? err.message : "stuatt.load_failed" }); }
    );
  }, []);

  useEffect(() => {
    loadSummary(date);
  }, [loadSummary, date]);

  const changeDate = (next: string) => {
    setDate(next);
    setSheets({});
    setOpenClassId(null);
  };

  const toggleClass = (classId: string) => {
    if (openClassId === classId) {
      setOpenClassId(null);
      return;
    }
    setOpenClassId(classId);
    if (!sheets[classId] || sheets[classId] === "error") {
      setSheets((prev) => ({ ...prev, [classId]: "loading" }));
      attendanceApi.getClassAttendance(classId, date).then(
        (sheet) => setSheets((prev) => ({ ...prev, [classId]: sheet as ClassAttendanceSheet })),
        () => setSheets((prev) => ({ ...prev, [classId]: "error" }))
      );
    }
  };

  const isLoading = loaded?.date !== date;
  const summary = loaded?.summary ?? null;
  const error = !isLoading ? loaded?.error ?? "" : "";
  const query = search.trim().toLowerCase();
  const classes = (summary?.classes || []).filter((c) =>
    c.totalStudents > 0 && (!query || c.className.toLowerCase().includes(query) || (c.formTeacherName || "").toLowerCase().includes(query))
  );
  const unmarked = summary
    ? Math.max(0, summary.overallTotalStudents - summary.overallPresentCount - summary.overallAbsentCount - summary.overallLateCount)
    : 0;
  const cards = summary
    ? [
        { label: t("satt.rate"), value: `${summary.overallAttendancePercentage}%`, tone: "text-[#053d26]" },
        { label: t("satt.st.Present"), value: summary.overallPresentCount, tone: "text-green-700" },
        { label: t("satt.st.Late"), value: summary.overallLateCount, tone: "text-amber-700" },
        { label: t("satt.st.Absent"), value: summary.overallAbsentCount, tone: "text-red-600" },
        { label: t("stuatt.unmarked"), value: unmarked, tone: "text-gray-700" },
      ]
    : [];

  return (
    <div className="max-w-[1400px] mx-auto space-y-6 pb-12">
      <Link href="/dashboard/students" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#053d26] hover:underline">
        <ArrowLeft className="h-4 w-4" /> {t("layout.nav.students")}
      </Link>
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#053d26]">{t("stuatt.title")}</h1>
          <p className="text-gray-600 text-sm mt-1">{t("stuatt.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isLoading && summary && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
          <div className="inline-flex items-center rounded-full border border-gray-200 bg-white">
            <button onClick={() => changeDate(shiftDate(date, -1))} aria-label={t("satt.prev_day")} className="p-2.5 text-gray-600 hover:text-gray-900">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <label htmlFor="summary-date" className="sr-only">{t("satt.date")}</label>
            <input
              id="summary-date"
              type="date"
              value={date}
              onChange={(e) => e.target.value && changeDate(e.target.value)}
              className="bg-transparent text-sm font-semibold text-gray-900 focus:outline-none"
            />
            <button onClick={() => changeDate(shiftDate(date, 1))} aria-label={t("satt.next_day")} className="p-2.5 text-gray-600 hover:text-gray-900">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {date !== localDateStr() && (
            <button onClick={() => changeDate(localDateStr())} className="px-4 py-2.5 rounded-full border border-gray-200 bg-white text-sm font-bold text-gray-700 hover:bg-gray-50">
              {t("satt.today")}
            </button>
          )}
        </div>
      </div>

      {isLoading && !summary ? (
        <div className="flex justify-center py-20"><Loader2 className="h-10 w-10 animate-spin text-[#053d26]" /></div>
      ) : error ? (
        <div className="flex items-center gap-3 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">
          <AlertCircle className="h-5 w-5 shrink-0" /> {t(error)}
          <button onClick={() => loadSummary(date)} className="ml-auto font-bold underline">{t("stf.try_again")}</button>
        </div>
      ) : summary && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {cards.map((card) => (
              <div key={card.label} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{card.label}</p>
                <p className={`text-3xl font-black mt-1 ${card.tone}`}>{card.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm">
            <div className="p-4 border-b border-gray-100">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <label htmlFor="class-search" className="sr-only">{t("stuatt.search")}</label>
                <input
                  id="class-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("stuatt.search")}
                  className="w-full rounded-xl bg-gray-100 pl-9 pr-4 py-2.5 text-sm text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26]"
                />
              </div>
            </div>

            {classes.length === 0 ? (
              <p className="px-5 py-12 text-sm text-gray-500 text-center">{query ? t("stuatt.no_match") : t("stuatt.no_classes")}</p>
            ) : (
              <ul className="divide-y divide-gray-50">
                {classes.map((c) => {
                  const isOpen = openClassId === c.classId;
                  const sheet = sheets[c.classId];
                  return (
                    <li key={c.classId}>
                      <button
                        onClick={() => toggleClass(c.classId)}
                        aria-expanded={isOpen}
                        className="w-full px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-left hover:bg-gray-50"
                      >
                        <span className="min-w-0 sm:w-56">
                          <span className="block font-bold text-gray-900 truncate">{c.className}</span>
                          <span className="block text-xs text-gray-500 truncate">
                            {c.formTeacherName ? t("stuatt.form_teacher", { name: c.formTeacherName }) : t("stuatt.no_form_teacher")}
                          </span>
                        </span>
                        <span className="flex-1 flex items-center gap-3">
                          <span className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden" aria-hidden="true">
                            <span className="block h-full bg-[#20c997]" style={{ width: `${c.attendancePercentage}%` }} />
                          </span>
                          <span className="text-sm font-bold text-gray-900 tabular-nums w-12 text-right">{c.attendancePercentage}%</span>
                        </span>
                        <span className="flex items-center gap-3 text-xs text-gray-600 tabular-nums">
                          <span className="text-green-700">{t("satt.st.Present")} {c.presentCount}</span>
                          <span className="text-amber-700">{t("satt.st.Late")} {c.lateCount}</span>
                          <span className="text-red-600">{t("satt.st.Absent")} {c.absentCount}</span>
                          <span className="text-gray-500 w-24 text-right">
                            {c.markedCount === 0 ? t("stuatt.not_taken") : c.unmarkedCount > 0 ? t("stuatt.n_unmarked", { n: c.unmarkedCount }) : t("stuatt.all_marked")}
                          </span>
                          <ChevronDown className={`h-4 w-4 text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                        </span>
                      </button>
                      {isOpen && (
                        <div className="px-4 sm:px-5 pb-4">
                          {sheet === "loading" || !sheet ? (
                            <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-[#053d26]" /></div>
                          ) : sheet === "error" ? (
                            <p className="text-sm text-red-600 py-2">{t("stuatt.load_failed")}</p>
                          ) : (
                            <ul className="divide-y divide-gray-50 rounded-xl border border-gray-100">
                              {sheet.records.map((record) => {
                                const style = studentStatusPill[record.status || "Unmarked"];
                                return (
                                  <li key={record.studentId} className="px-3 py-2 flex items-center justify-between gap-3 text-sm">
                                    <span className="min-w-0 truncate">
                                      <span className="font-semibold text-gray-900">{record.fullName}</span>
                                      <span className="text-xs text-gray-500"> · {record.admissionNumber}</span>
                                    </span>
                                    <span className="flex items-center gap-2 shrink-0">
                                      {record.checkInAt && (
                                        <span className="text-xs text-gray-500 tabular-nums">
                                          {formatTime(record.checkInAt, locale)}{record.checkOutAt ? ` – ${formatTime(record.checkOutAt, locale)}` : ""}
                                        </span>
                                      )}
                                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${style.pill}`}>{t(style.label)}</span>
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
