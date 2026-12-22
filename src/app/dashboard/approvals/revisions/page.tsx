"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, Clock, History, Loader2, PencilLine, RefreshCw, Search, Undo2 } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import { resultApi, RevisionHistoryItem } from "@/lib/api";

type Filter = "all" | RevisionHistoryItem["state"];
const FILTERS: Filter[] = ["all", "waiting", "resubmitted", "approved"];

const STATE_STYLE: Record<RevisionHistoryItem["state"], { icon: typeof Clock; className: string }> = {
  waiting: { icon: Clock, className: "bg-amber-50 text-amber-800 ring-amber-200" },
  resubmitted: { icon: RefreshCw, className: "bg-blue-50 text-blue-800 ring-blue-200" },
  approved: { icon: CheckCircle2, className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
};

/** Every class whose results an admin sent back to the form teacher, and where each one is now. */
export default function RevisionHistoryPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const [items, setItems] = useState<RevisionHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat(localeFor(language), { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }),
    [language]
  );
  const when = (iso: string) => dateFmt.format(new Date(iso));

  useEffect(() => {
    try {
      const role = JSON.parse(localStorage.getItem("leoned_user") || "{}").role;
      if (role && role !== "SchoolAdmin") {
        router.push("/dashboard");
        return;
      }
    } catch {}
    let alive = true;
    resultApi
      .getRevisionHistory()
      .then(
        (list) => {
          if (!alive) return;
          setItems(list);
          setError(false);
        },
        () => alive && setError(true)
      )
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [attempt, router]);

  const termLabel = (name: string | null) =>
    name === "First" ? t("rc.term_first") : name === "Second" ? t("rc.term_second") : name === "Third" ? t("rc.term_third") : name ? t("rc.term_n", { n: name }) : "";

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: items.length, waiting: 0, resubmitted: 0, approved: 0 };
    items.forEach((i) => c[i.state]++);
    return c;
  }, [items]);

  const q = query.trim().toLowerCase();
  const shown = items.filter(
    (i) =>
      (filter === "all" || i.state === filter) &&
      (!q || i.className.toLowerCase().includes(q) || (i.formTeacherName || "").toLowerCase().includes(q))
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10 px-4 sm:px-6 lg:px-8 pt-4">
      <PageHeader
        icon={History}
        title={t("arh.title")}
        subtitle={t("arh.subtitle")}
        back={{ label: t("apr.title"), href: "/dashboard/approvals" }}
      />

      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        </div>
      ) : error ? (
        <div className="bg-white rounded-3xl border border-gray-100 p-10 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <p className="mt-3 text-gray-700">{t("arh.load_failed")}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setAttempt((n) => n + 1);
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#053d26] px-5 py-2.5 text-sm font-bold text-white"
          >
            <RefreshCw className="h-4 w-4" /> {t("arh.retry")}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-3xl border border-gray-100 p-10 text-center">
          <Undo2 className="mx-auto h-9 w-9 text-gray-400" />
          <h2 className="mt-3 text-lg font-bold text-gray-900">{t("arh.empty")}</h2>
          <p className="mx-auto mt-1 max-w-md text-sm font-medium text-gray-500">{t("arh.empty_d")}</p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div role="group" className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold ring-1 transition-colors ${
                    filter === f ? "bg-[#053d26] text-white ring-transparent" : "bg-white text-gray-700 ring-gray-200 hover:bg-gray-50"
                  }`}
                >
                  {t(`arh.f_${f}`)}
                  <span className={`rounded-full px-1.5 text-xs tabular-nums ${filter === f ? "bg-white/20" : "bg-gray-100 text-gray-600"}`}>{counts[f]}</span>
                </button>
              ))}
            </div>
            <label className="relative block sm:w-64">
              <span className="sr-only">{t("arh.search")}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("arh.search")}
                className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-sm font-medium text-gray-800 outline-none focus:border-[#053d26]"
              />
            </label>
          </div>

          {shown.length === 0 ? (
            <p className="rounded-3xl bg-white border border-gray-100 p-8 text-center text-sm font-medium text-gray-500">{t("arh.none_filter")}</p>
          ) : (
            <ul className="space-y-4">
              {shown.map((item) => {
                const style = STATE_STYLE[item.state];
                const StateIcon = style.icon;
                const href =
                  item.state === "approved"
                    ? `/dashboard/approvals/approved-results?classId=${item.classId}`
                    : `/dashboard/approvals/class-results?classId=${item.classId}`;
                return (
                  <li key={item.id} className="bg-white rounded-3xl border border-gray-100 p-5 sm:p-6 shadow-[0_8px_30px_rgba(0,0,0,0.02)]">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-lg font-bold text-gray-900">{item.className || t("arh.unknown_class")}</h2>
                        <p className="mt-0.5 text-sm font-medium text-gray-500">
                          {[termLabel(item.termName), item.sessionName].filter(Boolean).join(" · ")}
                          {" · "}
                          {item.formTeacherName ? t("arh.ft", { name: item.formTeacherName }) : t("arh.no_ft")}
                        </p>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${style.className}`}>
                        <StateIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {t(`arh.state_${item.state}`)}
                      </span>
                    </div>

                    <blockquote className="mt-4 rounded-2xl bg-gray-50 px-4 py-3 text-sm font-medium text-gray-800 whitespace-pre-wrap">
                      <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">{t("arh.note")}</span>
                      {item.note || <span className="text-gray-500 italic">{t("arh.no_note")}</span>}
                    </blockquote>

                    <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                      <ol className="space-y-1 text-xs font-semibold text-gray-500">
                        <li>
                          {t("arh.sent", { date: when(item.requestedAt) })}
                          {item.requestedByName ? ` ${t("arh.by", { name: item.requestedByName })}` : ""}
                        </li>
                        {item.resubmittedAt && <li>{t("arh.resub_on", { date: when(item.resubmittedAt) })}</li>}
                        {item.approvedAt && <li>{t("arh.appr_on", { date: when(item.approvedAt) })}</li>}
                      </ol>
                      <div className="flex flex-wrap gap-2">
                      {item.state === "waiting" && (
                        <button
                          type="button"
                          onClick={() => router.push(`/dashboard/approvals/correct-scores?classId=${item.classId}`)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#053d26] ring-1 ring-gray-200 hover:bg-gray-50"
                        >
                          <PencilLine className="h-4 w-4" /> {t("csc.link")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => router.push(href)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#053d26] ring-1 ring-gray-200 hover:bg-gray-50"
                      >
                        {t("arh.open")} <ArrowRight className="h-4 w-4" />
                      </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
