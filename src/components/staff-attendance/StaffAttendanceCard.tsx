"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, UserCheck } from "lucide-react";
import { staffAttendanceApi, StaffRegister } from "@/lib/api";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import { staffStatusStyle, localDateStr, formatTime } from "./status";

/** Rows shown before "open the full sheet". */
const PREVIEW_ROWS = 6;

/** Today's staff attendance at a glance, linking to the full staff attendance sheet. */
export default function StaffAttendanceCard() {
  const { t, tv, language } = useLanguage();
  const locale = localeFor(language);
  const [register, setRegister] = useState<StaffRegister | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    staffAttendanceApi.getRegister(localDateStr()).then(setRegister, () => setFailed(true));
  }, []);

  const summary = register?.summary;
  const counts = summary
    ? [
        { label: t("satt.st.Present"), value: summary.present, tone: "text-green-700" },
        { label: t("satt.st.Late"), value: summary.late, tone: "text-amber-700" },
        { label: t("satt.st.Absent"), value: summary.absent + summary.excused, tone: "text-red-600" },
        { label: t("satt.st.NotIn"), value: summary.notIn, tone: "text-gray-700" },
      ]
    : [];

  return (
    <section className="bg-white rounded-[2rem] shadow-sm border border-gray-100 p-6" aria-labelledby="staff-attendance-card-title">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#053d26]/10 text-[#053d26] flex items-center justify-center">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 id="staff-attendance-card-title" className="font-bold text-gray-900">{t("satt.card_title")}</h2>
            <p className="text-xs text-gray-500">
              {new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
              {register && !register.isWorkingDay && <> · {register.dayOffReason || t("satt.st.DayOff")}</>}
            </p>
          </div>
        </div>
        <Link href="/dashboard/staff-attendance" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#053d26] hover:underline shrink-0">
          {t("satt.open_sheet")} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {failed ? (
        <p className="text-sm text-gray-500">{t("satt.load_failed")}</p>
      ) : !register ? (
        <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-[#053d26]" /></div>
      ) : register.staff.length === 0 ? (
        <p className="text-sm text-gray-500">{t("satt.no_staff")}</p>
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
            {register.staff.slice(0, PREVIEW_ROWS).map((member) => {
              const style = staffStatusStyle[member.status];
              return (
                <li key={member.userId} className="px-3 py-2 flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">
                    <span className="font-semibold text-gray-900">{member.fullName}</span>
                    <span className="text-xs text-gray-500"> · {tv("role", member.role)}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {member.checkInAt && <span className="text-xs text-gray-500 tabular-nums">{formatTime(member.checkInAt, locale)}</span>}
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${style.pill}`}>{t(style.label)}</span>
                  </span>
                </li>
              );
            })}
            {register.staff.length > PREVIEW_ROWS && (
              <li className="px-3 py-2 text-xs">
                <Link href="/dashboard/staff-attendance" className="font-semibold text-[#053d26] hover:underline">
                  {t("satt.and_more", { n: register.staff.length - PREVIEW_ROWS })}
                </Link>
              </li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}
