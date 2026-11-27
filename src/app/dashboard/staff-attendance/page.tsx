"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Loader2,
  QrCode,
  Search,
  Trash2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { staffAttendanceApi, StaffRegister, StaffAttendanceStatus, SchoolDayOff, StaffMember } from "@/lib/api";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import StaffAttendanceHistory from "@/components/staff-attendance/StaffAttendanceHistory";
import { staffStatusStyle, localDateStr, shiftDate, formatTime, formatDay, saveBlob } from "@/components/staff-attendance/status";

const MARKABLE: StaffAttendanceStatus[] = ["Present", "Late", "Absent", "Excused"];
const ROLE_FILTERS = ["All", "Teacher", "Bursar", "AttendanceOfficer"] as const;

export default function StaffAttendancePage() {
  const { t, tv, language } = useLanguage();
  const locale = localeFor(language);
  const [date, setDate] = useState(localDateStr());
  // The last loaded register and the date it is for; while that differs from `date` a new one is loading
  const [loaded, setLoaded] = useState<{ date: string; register?: StaffRegister; error?: string } | null>(null);
  const latestDate = useRef(date);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<(typeof ROLE_FILTERS)[number]>("All");
  const [historyFor, setHistoryFor] = useState<StaffMember | null>(null);
  const [downloadingUserId, setDownloadingUserId] = useState<string | null>(null);

  const [daysOff, setDaysOff] = useState<SchoolDayOff[]>([]);
  const [newDayOff, setNewDayOff] = useState({ date: "", reason: "" });
  const [isAddingDayOff, setIsAddingDayOff] = useState(false);

  const loadRegister = useCallback((forDate: string) => {
    latestDate.current = forDate;
    return staffAttendanceApi.getRegister(forDate).then(
      (register) => { if (latestDate.current === forDate) setLoaded({ date: forDate, register }); },
      (err) => { if (latestDate.current === forDate) setLoaded({ date: forDate, error: err instanceof Error ? err.message : "satt.load_failed" }); }
    );
  }, []);
  const fetchRegister = useCallback(() => loadRegister(date), [loadRegister, date]);

  const fetchDaysOff = useCallback(() =>
    staffAttendanceApi.getDaysOff(localDateStr()).then(setDaysOff, () => setDaysOff([])), []);

  useEffect(() => {
    loadRegister(date);
  }, [loadRegister, date]);

  useEffect(() => {
    fetchDaysOff();
  }, [fetchDaysOff]);

  const isLoading = loaded?.date !== date;
  const register = loaded?.register ?? null;
  const error = !isLoading ? loaded?.error ?? "" : "";

  const setStatus = async (userId: string, value: string) => {
    setSavingUserId(userId);
    try {
      if (value === "clear") await staffAttendanceApi.clear(userId, date);
      else await staffAttendanceApi.mark(date, [{ userId, status: value as StaffAttendanceStatus }]);
      await fetchRegister();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("satt.save_failed"));
    } finally {
      setSavingUserId(null);
    }
  };

  const markNotInAbsent = async () => {
    const notIn = register?.staff.filter((s) => s.status === "NotIn") || [];
    if (notIn.length === 0) return;
    setSavingUserId("all");
    try {
      await staffAttendanceApi.mark(date, notIn.map((s) => ({ userId: s.userId, status: "Absent" as const })));
      await fetchRegister();
      toast.success(t("satt.marked_absent", { n: notIn.length }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("satt.save_failed"));
    } finally {
      setSavingUserId(null);
    }
  };

  const downloadCard = async (member: StaffMember) => {
    setDownloadingUserId(member.userId);
    try {
      saveBlob(await staffAttendanceApi.downloadIdCardPdf(member.userId), `staff_id_card_${member.staffNumber || member.userId}.pdf`);
    } catch {
      toast.error(t("satt.card_failed"));
    } finally {
      setDownloadingUserId(null);
    }
  };

  const addDayOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDayOff.date) return;
    setIsAddingDayOff(true);
    try {
      await staffAttendanceApi.addDayOff(newDayOff.date, newDayOff.reason.trim());
      setNewDayOff({ date: "", reason: "" });
      await Promise.all([fetchDaysOff(), fetchRegister()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("satt.save_failed"));
    } finally {
      setIsAddingDayOff(false);
    }
  };

  const removeDayOff = async (id: string) => {
    try {
      await staffAttendanceApi.removeDayOff(id);
      await Promise.all([fetchDaysOff(), fetchRegister()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("satt.save_failed"));
    }
  };

  const loadHistory = useCallback(
    (from: string, to: string) => staffAttendanceApi.getHistory(historyFor!.userId, from, to),
    [historyFor]
  );

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (register?.staff || []).filter((s) =>
      (roleFilter === "All" || s.role === roleFilter) &&
      (!query || s.fullName.toLowerCase().includes(query) || s.staffNumber.toLowerCase().includes(query))
    );
  }, [register, search, roleFilter]);

  const summary = register?.summary;
  const isToday = register ? register.date === register.today : date === localDateStr();
  const cards = summary
    ? [
        { label: t("satt.st.Present"), value: summary.present, tone: "text-green-700" },
        { label: t("satt.st.Late"), value: summary.late, tone: "text-amber-700" },
        { label: t("satt.st.Absent"), value: summary.absent, tone: "text-red-600" },
        { label: t("satt.st.Excused"), value: summary.excused, tone: "text-blue-700" },
        { label: t("satt.st.NotIn"), value: summary.notIn, tone: "text-gray-700" },
      ]
    : [];

  return (
    <div className="max-w-[1400px] mx-auto space-y-6 pb-12">
      <Link href="/dashboard/faculty" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#053d26] hover:underline">
        <ArrowLeft className="h-4 w-4" /> {t("layout.nav.teachers")}
      </Link>
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#053d26]">{t("satt.nav")}</h1>
          <p className="text-gray-600 text-sm mt-1">{t("satt.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-gray-200 bg-white">
            <button onClick={() => setDate(shiftDate(date, -1))} aria-label={t("satt.prev_day")} className="p-2.5 text-gray-600 hover:text-gray-900">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <label htmlFor="register-date" className="sr-only">{t("satt.date")}</label>
            <input
              id="register-date"
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="bg-transparent text-sm font-semibold text-gray-900 focus:outline-none"
            />
            <button onClick={() => setDate(shiftDate(date, 1))} aria-label={t("satt.next_day")} className="p-2.5 text-gray-600 hover:text-gray-900">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {isLoading && register && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
          {!isToday && (
            <button onClick={() => setDate(localDateStr())} className="px-4 py-2.5 rounded-full border border-gray-200 bg-white text-sm font-bold text-gray-700 hover:bg-gray-50">
              {t("satt.today")}
            </button>
          )}
          <Link href="/dashboard/scanner" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#053d26] text-white text-sm font-bold hover:bg-[#042c1b]">
            <QrCode className="h-4 w-4" /> {t("satt.open_scanner")}
          </Link>
        </div>
      </div>

      {register && !register.isWorkingDay && (
        <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
          <CalendarOff className="h-5 w-5 shrink-0 text-gray-500" />
          {register.dayOffReason ? t("satt.day_off_reason", { reason: register.dayOffReason }) : t("satt.not_working_day")}
        </div>
      )}

      {isLoading && !register ? (
        <div className="flex justify-center py-20"><Loader2 className="h-10 w-10 animate-spin text-[#053d26]" /></div>
      ) : error ? (
        <div className="flex items-center gap-3 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">
          <AlertCircle className="h-5 w-5 shrink-0" /> {t(error)}
          <button onClick={fetchRegister} className="ml-auto font-bold underline">{t("stf.try_again")}</button>
        </div>
      ) : register && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {cards.map((card) => (
              <div key={card.label} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{card.label}</p>
                <p className={`text-3xl font-black mt-1 ${card.tone}`}>{card.value}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            {t("satt.total_staff", { n: summary?.total ?? 0 })}
            {register.lateEnabled && <> · {t("satt.late_rule_on", { time: register.lateAfter })}</>}
          </p>

          <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center gap-3 p-4 border-b border-gray-100">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <label htmlFor="staff-search" className="sr-only">{t("satt.search")}</label>
                <input
                  id="staff-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("satt.search")}
                  className="w-full rounded-xl bg-gray-100 pl-9 pr-4 py-2.5 text-sm text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26]"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {ROLE_FILTERS.map((role) => (
                  <button
                    key={role}
                    onClick={() => setRoleFilter(role)}
                    aria-pressed={roleFilter === role}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${roleFilter === role ? "bg-[#053d26] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
                  >
                    {role === "All" ? t("satt.all_roles") : tv("role", role)}
                  </button>
                ))}
              </div>
              {summary && summary.notIn > 0 && register.isWorkingDay && (
                <button
                  onClick={markNotInAbsent}
                  disabled={savingUserId !== null}
                  className="px-4 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-bold hover:bg-red-50 disabled:opacity-60"
                >
                  {t("satt.mark_rest_absent", { n: summary.notIn })}
                </button>
              )}
            </div>

            {rows.length === 0 ? (
              <p className="px-5 py-12 text-sm text-gray-500 text-center">{register.staff.length === 0 ? t("satt.no_staff") : t("satt.no_match")}</p>
            ) : (
              <ul className="divide-y divide-gray-50">
                {rows.map((member) => {
                  const style = staffStatusStyle[member.status];
                  const selectValue = MARKABLE.includes(member.status as StaffAttendanceStatus) ? member.status : "";
                  return (
                    <li key={member.userId} className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 shrink-0 rounded-full bg-gradient-to-br from-[#053d26] to-[#0a5c3a] text-white flex items-center justify-center font-bold">
                          {member.fullName.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 truncate">{member.fullName}</p>
                          <p className="text-xs text-gray-500">{tv("role", member.role)} · {member.staffNumber}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                        <span className="text-xs text-gray-500 tabular-nums min-w-[7rem]">
                          {member.checkInAt
                            ? `${t("satt.in")} ${formatTime(member.checkInAt, locale)}${register.checkOutEnabled ? ` · ${t("satt.out")} ${formatTime(member.checkOutAt, locale)}` : ""}`
                            : ""}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${style.pill}`}>{t(style.label)}</span>
                        <label htmlFor={`status-${member.userId}`} className="sr-only">{t("satt.set_status", { name: member.fullName })}</label>
                        <select
                          id={`status-${member.userId}`}
                          value={selectValue}
                          disabled={savingUserId !== null}
                          onChange={(e) => setStatus(member.userId, e.target.value)}
                          className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#053d26] disabled:opacity-60"
                        >
                          <option value="" disabled>{t("satt.mark")}</option>
                          {MARKABLE.map((status) => <option key={status} value={status}>{t(staffStatusStyle[status].label)}</option>)}
                          {selectValue && <option value="clear">{t("satt.clear")}</option>}
                        </select>
                        {savingUserId === member.userId && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
                        <button onClick={() => setHistoryFor(member)} aria-label={t("satt.history_for", { name: member.fullName })} title={t("satt.history")} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                          <History className="h-4 w-4" />
                        </button>
                        <button onClick={() => downloadCard(member)} disabled={downloadingUserId === member.userId} aria-label={t("satt.card_for", { name: member.fullName })} title={t("satt.id_card")} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-60">
                          {downloadingUserId === member.userId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm p-5 space-y-4">
        <div>
          <h2 className="font-bold text-gray-900">{t("satt.days_off")}</h2>
          <p className="text-xs text-gray-500 mt-1">{t("satt.days_off_d")}</p>
        </div>
        <form onSubmit={addDayOff} className="flex flex-col sm:flex-row gap-2">
          <label htmlFor="day-off-date" className="sr-only">{t("satt.date")}</label>
          <input
            id="day-off-date"
            type="date"
            required
            value={newDayOff.date}
            onChange={(e) => setNewDayOff((d) => ({ ...d, date: e.target.value }))}
            className="rounded-xl bg-gray-100 px-3 py-2.5 text-sm text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26]"
          />
          <label htmlFor="day-off-reason" className="sr-only">{t("satt.reason")}</label>
          <input
            id="day-off-reason"
            value={newDayOff.reason}
            maxLength={150}
            onChange={(e) => setNewDayOff((d) => ({ ...d, reason: e.target.value }))}
            placeholder={t("satt.reason_ph")}
            className="flex-1 rounded-xl bg-gray-100 px-3 py-2.5 text-sm text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26]"
          />
          <button type="submit" disabled={isAddingDayOff || !newDayOff.date} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#053d26] text-white text-sm font-bold hover:bg-[#042c1b] disabled:opacity-60">
            {isAddingDayOff && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("satt.add_day_off")}
          </button>
        </form>
        {daysOff.length === 0 ? (
          <p className="text-sm text-gray-500">{t("satt.no_days_off")}</p>
        ) : (
          <ul className="divide-y divide-gray-50 rounded-2xl border border-gray-100">
            {daysOff.map((day) => (
              <li key={day.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="font-semibold text-gray-900">{formatDay(day.date, locale)}</span>
                  {day.reason && <span className="text-gray-500"> · {day.reason}</span>}
                </span>
                <button onClick={() => removeDayOff(day.id)} aria-label={t("satt.remove_day_off", { date: formatDay(day.date, locale) })} className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-gray-500">
          {t("satt.work_days_hint")} <Link href="/dashboard/settings/notifications" className="font-bold text-[#053d26] underline">{t("satt.open_settings")}</Link>
        </p>
      </div>

      {historyFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="history-title">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setHistoryFor(null)} />
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-gray-50 rounded-[2rem] shadow-2xl p-6">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 id="history-title" className="text-xl font-bold text-gray-900">{historyFor.fullName}</h2>
                <p className="text-sm text-gray-500">{tv("role", historyFor.role)} · {historyFor.staffNumber}</p>
              </div>
              <button onClick={() => setHistoryFor(null)} aria-label={t("common.close")} className="p-2 rounded-full text-gray-400 hover:bg-white hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <StaffAttendanceHistory load={loadHistory} />
          </div>
        </div>
      )}
    </div>
  );
}
