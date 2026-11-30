"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2, Save, Loader2, RotateCcw } from "lucide-react";
import toast from "react-hot-toast";
import { gradingApi, classApi, GradingRule, SchoolClass } from "@/lib/api";
import { DEFAULT_GRADING_RULES, gradeFor, sortRules } from "@/lib/grading";
import { useLanguage } from "@/components/LanguageProvider";

type BandRow = { grade: string; minScore: string; maxScore: string; remark: string };

const SCHOOL_WIDE = "";

const toRows = (rules: GradingRule[]): BandRow[] =>
  sortRules(rules).map((r) => ({ grade: r.grade, minScore: String(r.minScore), maxScore: String(r.maxScore), remark: r.remark || "" }));

/** Same checks as the server, so admins see problems before saving. Returns a translation key or null. */
function validateRows(rows: BandRow[]): string | null {
  if (rows.length === 0) return "grd.err_empty";
  if (rows.length > 15) return "grd.err_too_many";
  for (const r of rows) {
    if (!r.grade.trim()) return "grd.err_label";
    if (!/^[A-Za-z0-9+-]+$/.test(r.grade.trim())) return "grd.err_label_chars";
    if (!/^\d+$/.test(r.minScore) || !/^\d+$/.test(r.maxScore)) return "grd.err_whole";
    if (Number(r.minScore) > Number(r.maxScore)) return "grd.err_min_max";
    if (Number(r.maxScore) > 100) return "grd.err_cover";
  }
  const labels = rows.map((r) => r.grade.trim().toUpperCase());
  if (new Set(labels).size !== labels.length) return "grd.err_duplicate";
  const ordered = [...rows].sort((a, b) => Number(a.minScore) - Number(b.minScore));
  if (Number(ordered[0].minScore) !== 0 || Number(ordered[ordered.length - 1].maxScore) !== 100) return "grd.err_cover";
  for (let i = 1; i < ordered.length; i += 1) {
    if (Number(ordered[i].minScore) !== Number(ordered[i - 1].maxScore) + 1) return "grd.err_gap";
  }
  return null;
}

const toRules = (rows: BandRow[]): GradingRule[] =>
  rows.map((r) => ({ grade: r.grade.trim(), minScore: Number(r.minScore), maxScore: Number(r.maxScore), remark: r.remark.trim() }));

export default function GradingSettings() {
  const { t } = useLanguage();
  const router = useRouter();

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [overrides, setOverrides] = useState<Set<string>>(new Set());
  const [scope, setScope] = useState<string>(SCHOOL_WIDE);
  const [rows, setRows] = useState<BandRow[]>([]);
  // For a class: whether it has its own scale (editable) or follows the school-wide one (read-only)
  const [classHasOwn, setClassHasOwn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testScore, setTestScore] = useState("");

  // School admins only
  useEffect(() => {
    try {
      const user = JSON.parse(localStorage.getItem("leoned_user") || "{}");
      const role = user.role?.toLowerCase();
      if (role === "teacher" || role === "faculty") router.push("/dashboard/faculty");
      else if (role === "student" || role === "parent" || role === "guardian") router.push("/dashboard/student-portal");
    } catch {}
  }, [router]);

  useEffect(() => {
    Promise.all([classApi.getAll().catch(() => []), gradingApi.getClassOverrides().catch(() => [])]).then(([cls, ovr]) => {
      setClasses(cls);
      setOverrides(new Set(ovr.map((o) => o.classId)));
    });
  }, []);

  const loadScope = useCallback((classId: string) =>
    gradingApi.getRules(classId || undefined)
      .then((rules) => {
        const list = rules.length > 0 ? rules : DEFAULT_GRADING_RULES;
        setRows(toRows(list));
        setClassHasOwn(!!classId && list[0]?.source === "class");
      })
      .catch(() => {
        toast.error(t("grd.load_failed"));
        setRows(toRows(DEFAULT_GRADING_RULES));
        setClassHasOwn(false);
      })
      .finally(() => setLoading(false)), [t]);

  useEffect(() => {
    loadScope(scope);
  }, [scope, loadScope]);

  const editable = scope === SCHOOL_WIDE || classHasOwn;
  const error = editable ? validateRows(rows) : null;
  const className = (c: SchoolClass) => `${c.name} ${c.arm || ""}`.trim();

  const updateRow = (index: number, field: keyof BandRow, value: string) => {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  };

  const handleSave = async () => {
    if (error) return;
    setSaving(true);
    try {
      await gradingApi.setRules({ classId: scope || null, rules: toRules(rows) });
      toast.success(t("grd.saved"));
      if (scope) setOverrides((prev) => new Set(prev).add(scope));
      await loadScope(scope);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("grd.save_failed"));
    } finally {
      setSaving(false);
    }
  };

  const handleUseSchoolWide = async () => {
    if (!scope) return;
    setSaving(true);
    try {
      if (overrides.has(scope)) await gradingApi.clearClassRules(scope);
      setOverrides((prev) => {
        const next = new Set(prev);
        next.delete(scope);
        return next;
      });
      toast.success(t("grd.reverted"));
      await loadScope(scope);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("grd.save_failed"));
    } finally {
      setSaving(false);
    }
  };

  const testValue = testScore === "" ? null : Number(testScore);

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex items-center gap-4">
        <button
          onClick={() => router.push("/dashboard/settings")}
          className="p-2 bg-gray-100 text-gray-600 rounded-full hover:bg-gray-200 transition-colors shrink-0"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-[#053d26]">{t("grd.title")}</h1>
          <p className="text-gray-600 text-sm mt-1">{t("grd.subtitle")}</p>
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <label className="block text-sm font-bold text-gray-700">{t("grd.applies_to")}</label>
        <select
          value={scope}
          onChange={(e) => {
            setLoading(true);
            setScope(e.target.value);
          }}
          className="w-full sm:w-80 px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#053d26]"
        >
          <option value={SCHOOL_WIDE}>{t("grd.school_wide")}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {className(c)}{overrides.has(c.id) ? ` — ${t("grd.own_scale")}` : ""}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500">{scope ? t("grd.class_hint") : t("grd.school_hint")}</p>
      </div>

      {loading ? (
        <div className="flex justify-center p-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#053d26]"></div>
        </div>
      ) : (
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-5">
          {scope && !classHasOwn && (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-gray-700">{t("grd.follows_school")}</p>
              <button
                onClick={() => setClassHasOwn(true)}
                className="shrink-0 px-5 py-2.5 rounded-full bg-[#053d26] text-white text-sm font-bold hover:bg-[#042c1b] transition-colors"
              >
                {t("grd.customise")}
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[10px] font-black uppercase tracking-wider text-gray-400 border-b border-gray-100">
                  <th className="py-3 pr-2 text-left">{t("grd.col_grade")}</th>
                  <th className="py-3 px-2 text-left">{t("grd.col_min")}</th>
                  <th className="py-3 px-2 text-left">{t("grd.col_max")}</th>
                  <th className="py-3 px-2 text-left">{t("grd.col_remark")}</th>
                  <th className="py-3 pl-2 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-gray-50">
                    <td className="py-2 pr-2">
                      <input value={r.grade} maxLength={10} disabled={!editable} onChange={(e) => updateRow(i, "grade", e.target.value)}
                        className="w-20 h-10 px-3 rounded-xl border border-gray-200 font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#053d26] disabled:bg-gray-100" />
                    </td>
                    <td className="py-2 px-2">
                      <input type="number" min={0} max={100} step={1} value={r.minScore} disabled={!editable} onChange={(e) => updateRow(i, "minScore", e.target.value)}
                        className="w-20 h-10 px-3 rounded-xl border border-gray-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#053d26] disabled:bg-gray-100" />
                    </td>
                    <td className="py-2 px-2">
                      <input type="number" min={0} max={100} step={1} value={r.maxScore} disabled={!editable} onChange={(e) => updateRow(i, "maxScore", e.target.value)}
                        className="w-20 h-10 px-3 rounded-xl border border-gray-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#053d26] disabled:bg-gray-100" />
                    </td>
                    <td className="py-2 px-2">
                      <input value={r.remark} maxLength={100} disabled={!editable} onChange={(e) => updateRow(i, "remark", e.target.value)}
                        className="w-full min-w-[8rem] h-10 px-3 rounded-xl border border-gray-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#053d26] disabled:bg-gray-100" />
                    </td>
                    <td className="py-2 pl-2">
                      {editable && rows.length > 1 && (
                        <button onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))} aria-label={t("grd.remove")}
                          className="p-2 text-gray-400 hover:text-red-600 transition-colors">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {editable && (
            <button
              onClick={() => setRows((prev) => [...prev, { grade: "", minScore: "", maxScore: "", remark: "" }])}
              disabled={rows.length >= 15}
              className="flex items-center gap-2 text-sm font-bold text-[#053d26] hover:underline disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> {t("grd.add_band")}
            </button>
          )}

          {error && <p className="text-sm font-semibold text-red-600">{t(error)}</p>}

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100">
            <label className="text-sm text-gray-600">{t("grd.test")}</label>
            <input type="number" min={0} max={100} value={testScore} onChange={(e) => setTestScore(e.target.value)}
              className="w-24 h-10 px-3 rounded-xl border border-gray-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#053d26]" />
            {testValue !== null && !error && (
              <span className="text-sm font-bold text-[#053d26]">→ {gradeFor(toRules(rows), testValue)}</span>
            )}
          </div>

          {editable && (
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
              {scope && (
                <button
                  onClick={handleUseSchoolWide}
                  disabled={saving}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-gray-200 text-gray-700 font-bold hover:bg-gray-50 disabled:opacity-50 transition-colors"
                >
                  <RotateCcw className="h-4 w-4" /> {t("grd.use_school")}
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={saving || !!error}
                className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#053d26] text-white font-bold hover:bg-[#042c1b] disabled:opacity-50 transition-colors"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t("grd.save")}
              </button>
            </div>
          )}

          <p className="text-xs text-gray-500">{t("grd.regrade_note")}</p>
        </div>
      )}
    </div>
  );
}
