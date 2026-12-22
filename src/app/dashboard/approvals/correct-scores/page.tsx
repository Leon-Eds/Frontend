"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { AlertCircle, History, Loader2, PencilLine, ShieldAlert, X } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import { classApi, resultApi, scoreApi, sessionApi, AssessmentPart, ScoreCorrectionEntry } from "@/lib/api";
import { partsOf, markOf } from "@/lib/assessment";

type Row = { id: string; studentId: string; studentName: string; admissionNumber: string; total: number; grade: string; marks: Record<string, number | null> };
type Subject = { id: string; name: string };

/**
 * School admins correct subject scores here, only while the class's results are sent back for
 * revision. Every change needs a reason and is kept in the corrections log below.
 */
function CorrectScoresInner() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const classId = useSearchParams().get("classId") || "";

  const [termId, setTermId] = useState("");
  const [className, setClassName] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [sentBack, setSentBack] = useState<boolean | null>(null);
  const [parts, setParts] = useState<AssessmentPart[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [log, setLog] = useState<ScoreCorrectionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  const [editing, setEditing] = useState<Row | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat(localeFor(language), { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }),
    [language]
  );

  // Class, current term, its subjects and whether it is sent back
  useEffect(() => {
    try {
      const role = JSON.parse(localStorage.getItem("leoned_user") || "{}").role;
      if (role && role !== "SchoolAdmin") {
        router.push("/dashboard");
        return;
      }
    } catch {}
    if (!classId) return;
    let alive = true;
    (async () => {
      try {
        const [sessions, cls] = await Promise.all([sessionApi.getAll(), classApi.getById(classId)]);
        const term = sessions.find((s) => s.isCurrent)?.terms?.find((tm) => tm.isCurrent);
        if (!term) throw new Error(t("rev.no_term"));
        const c = cls as unknown as { name?: string; arm?: string; subjects?: Array<{ subjectId?: string; subjectName?: string; id?: string; name?: string }> };
        const subs = (c.subjects || [])
          .map((s) => ({ id: s.subjectId || s.id || "", name: s.subjectName || s.name || "" }))
          .filter((s) => s.id)
          .sort((a, b) => a.name.localeCompare(b.name));
        const results = await resultApi.getClassResults(classId, term.id);
        const status = String((results as { status?: string })?.status || "").toLowerCase();
        if (!alive) return;
        setTermId(term.id);
        setClassName(`${c.name || ""} ${c.arm || ""}`.trim());
        setSubjects(subs);
        setSubjectId((cur) => cur || subs[0]?.id || "");
        setSentBack(status === "revision requested");
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : t("csc.load_failed"));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [classId, router, t]);

  // The chosen subject's score sheet and the class's corrections log
  useEffect(() => {
    if (!classId || !termId || !subjectId) return;
    let alive = true;
    Promise.all([scoreApi.getScoresheet(classId, subjectId, termId), scoreApi.getCorrections(classId, termId).catch(() => [])])
      .then(([sheet, corrections]) => {
        if (!alive) return;
        const sheetParts = partsOf(sheet);
        const list = ((sheet as { scores?: unknown[] })?.scores || []) as Array<Record<string, unknown>>;
        setParts(sheetParts);
        setRows(
          list.map((s) => ({
            id: String(s.id),
            studentId: String(s.studentId),
            studentName: String(s.studentName || ""),
            admissionNumber: String(s.admissionNumber || ""),
            total: Number(s.total || 0),
            grade: String(s.grade || ""),
            marks: Object.fromEntries(sheetParts.map((p) => [p.key, markOf(s as never, p.key)])),
          }))
        );
        setLog(corrections);
        setError("");
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : t("csc.load_failed")))
      .finally(() => alive && setSheetLoading(false));
    return () => {
      alive = false;
    };
  }, [classId, termId, subjectId, reload, t]);

  const startEdit = (row: Row) => {
    setEditing(row);
    setDraft(Object.fromEntries(parts.map((p) => [p.key, row.marks[p.key] == null ? "" : String(row.marks[p.key])])));
    setReason("");
  };

  const draftTotal = parts.reduce((sum, p) => sum + (Number(draft[p.key]) || 0), 0);
  const invalidPart = parts.find((p) => draft[p.key] !== "" && (Number.isNaN(Number(draft[p.key])) || Number(draft[p.key]) < 0 || Number(draft[p.key]) > p.maxScore));

  const save = async () => {
    if (!editing || invalidPart || reason.trim().length < 5) return;
    setSaving(true);
    try {
      const componentScores = Object.fromEntries(parts.map((p) => [p.key, draft[p.key] === "" ? null : Number(draft[p.key])]));
      await scoreApi.adminCorrect({ scoreId: editing.id, componentScores, reason: reason.trim() });
      toast.success(t("csc.saved", { name: editing.studentName }));
      setEditing(null);
      setSheetLoading(true);
      setReload((n) => n + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("csc.save_failed"));
    } finally {
      setSaving(false);
    }
  };

  const fmtMarks = (m: Record<string, number | null>) => parts.map((p) => `${p.name} ${m?.[p.key] ?? "–"}`).join(", ");

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10 px-4 sm:px-6 lg:px-8 pt-4">
      <PageHeader
        icon={PencilLine}
        title={t("csc.title")}
        subtitle={className ? t("csc.subtitle_cls", { cls: className }) : t("csc.subtitle")}
        back={{ label: t("apr.title"), href: classId ? `/dashboard/approvals/class-results?classId=${classId}` : "/dashboard/approvals" }}
      />

      {!classId ? (
        <Notice text={t("csc.no_class")} />
      ) : loading ? (
        <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-gray-400" /></div>
      ) : error && !rows.length ? (
        <Notice text={error} />
      ) : !sentBack ? (
        <div className="bg-white rounded-3xl border border-gray-100 p-8 text-center">
          <ShieldAlert className="mx-auto h-9 w-9 text-amber-600" />
          <h2 className="mt-3 text-lg font-bold text-gray-900">{t("csc.locked")}</h2>
          <p className="mx-auto mt-1 max-w-lg text-sm font-medium text-gray-500">{t("csc.locked_d")}</p>
          <Link href={`/dashboard/approvals/class-results?classId=${classId}`} className="mt-5 inline-flex rounded-xl bg-[#053d26] px-5 py-2.5 text-sm font-bold text-white">
            {t("csc.open_results")}
          </Link>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            {t("csc.rules")}
          </div>

          <div className="bg-white rounded-3xl border border-gray-100 p-5 sm:p-6 shadow-[0_8px_30px_rgba(0,0,0,0.02)]">
            <label className="block text-sm font-bold text-gray-700" htmlFor="csc-subject">{t("csc.subject")}</label>
            <select
              id="csc-subject"
              value={subjectId}
              onChange={(e) => {
                setSheetLoading(true);
                setEditing(null);
                setSubjectId(e.target.value);
              }}
              className="mt-2 w-full sm:w-80 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-semibold text-gray-800"
            >
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>

            <div className={`mt-5 overflow-x-auto transition-opacity ${sheetLoading ? "opacity-50" : ""}`}>
              {rows.length === 0 ? (
                <p className="py-8 text-center text-sm font-medium text-gray-500">{t("csc.no_scores")}</p>
              ) : (
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-xs font-bold uppercase tracking-wide text-gray-500">
                      <th className="py-2 pr-3">{t("csc.student")}</th>
                      {parts.map((p) => <th key={p.key} className="px-2 py-2 text-right">{p.name} <span className="font-semibold normal-case text-gray-400">/{p.maxScore}</span></th>)}
                      <th className="px-2 py-2 text-right">{t("csc.total")}</th>
                      <th className="px-2 py-2 text-center">{t("csc.grade")}</th>
                      <th className="py-2 pl-2"><span className="sr-only">{t("csc.correct")}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-b border-gray-100 last:border-0">
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-gray-900">{r.studentName}</div>
                          <div className="text-xs font-medium text-gray-500">{r.admissionNumber}</div>
                        </td>
                        {parts.map((p) => <td key={p.key} className="px-2 py-2.5 text-right tabular-nums text-gray-800">{r.marks[p.key] ?? "–"}</td>)}
                        <td className="px-2 py-2.5 text-right font-bold tabular-nums text-gray-900">{r.total}</td>
                        <td className="px-2 py-2.5 text-center font-bold text-gray-900">{r.grade}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <button type="button" onClick={() => startEdit(r)} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-[#053d26] ring-1 ring-gray-200 hover:bg-gray-50">
                            <PencilLine className="h-3.5 w-3.5" /> {t("csc.correct")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}

      {classId && !loading && (
        <section className="bg-white rounded-3xl border border-gray-100 p-5 sm:p-6 shadow-[0_8px_30px_rgba(0,0,0,0.02)]">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900"><History className="h-4 w-4" /> {t("csc.log")}</h2>
          {log.length === 0 ? (
            <p className="mt-3 text-sm font-medium text-gray-500">{t("csc.log_empty")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-gray-100">
              {log.map((c) => (
                <li key={c.id} className="py-3 text-sm">
                  <div className="font-bold text-gray-900">{c.studentName} · {c.subjectName}</div>
                  <div className="mt-0.5 font-semibold text-gray-700 tabular-nums">
                    {t("csc.change", { before: `${c.before.total} (${c.before.grade})`, after: `${c.after.total} (${c.after.grade})` })}
                  </div>
                  <div className="text-xs font-medium text-gray-500">{fmtMarks(c.before.componentScores)} → {fmtMarks(c.after.componentScores)}</div>
                  <div className="mt-1 text-gray-800">“{c.reason}”</div>
                  <div className="mt-0.5 text-xs font-semibold text-gray-500">{t("csc.by", { name: c.changedByName || "—", date: dateFmt.format(new Date(c.createdAt)) })}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="csc-edit-title">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="csc-edit-title" className="text-lg font-bold text-gray-900">{t("csc.edit_title", { name: editing.studentName })}</h3>
                <p className="text-sm font-medium text-gray-500">{subjects.find((s) => s.id === subjectId)?.name} · {t("csc.current", { total: editing.total, grade: editing.grade })}</p>
              </div>
              <button type="button" onClick={() => setEditing(null)} aria-label={t("csc.cancel")} className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {parts.map((p) => (
                <label key={p.key} className="block text-xs font-bold text-gray-600">
                  {p.name} <span className="font-semibold text-gray-400">/ {p.maxScore}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={p.maxScore}
                    step="0.5"
                    value={draft[p.key] ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, [p.key]: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-base font-bold text-gray-900 tabular-nums"
                  />
                </label>
              ))}
            </div>
            <p className="mt-2 text-sm font-semibold text-gray-700 tabular-nums">{t("csc.new_total", { total: draftTotal })}</p>
            {invalidPart && <p className="mt-1 text-sm font-semibold text-red-600">{t("csc.out_of_range", { part: invalidPart.name, max: invalidPart.maxScore })}</p>}
            <label className="mt-4 block text-sm font-bold text-gray-700">
              {t("csc.reason")}
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder={t("csc.reason_ph")}
                className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-900"
              />
            </label>
            <p className="mt-1 text-xs font-medium text-gray-500">{t("csc.reason_d")}</p>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setEditing(null)} className="rounded-xl px-4 py-2.5 text-sm font-bold text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50">{t("csc.cancel")}</button>
              <button
                type="button"
                onClick={save}
                disabled={saving || !!invalidPart || reason.trim().length < 5}
                className="inline-flex items-center gap-2 rounded-xl bg-[#053d26] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("csc.save")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <div className="bg-white rounded-3xl border border-gray-100 p-10 text-center">
      <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
      <p className="mt-3 text-gray-700">{text}</p>
    </div>
  );
}

export default function CorrectScoresPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-gray-400" /></div>}>
      <CorrectScoresInner />
    </Suspense>
  );
}
