"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2, Save, Loader2, RotateCcw, ChevronUp, ChevronDown, Lock } from "lucide-react";
import toast from "react-hot-toast";
import { assessmentApi, classApi, sessionApi, AssessmentPart, SchoolClass } from "@/lib/api";
import { DEFAULT_ASSESSMENT_PARTS } from "@/lib/assessment";
import { useLanguage } from "@/components/LanguageProvider";

type PartRow = { key?: string; name: string; maxScore: string };

const SCHOOL_WIDE = "";
const MAX_PARTS = 10;

const toRows = (parts: AssessmentPart[]): PartRow[] => parts.map((p) => ({ key: p.key, name: p.name, maxScore: String(p.maxScore) }));

const sumOf = (rows: PartRow[]) => rows.reduce((sum, r) => sum + (/^\d+$/.test(r.maxScore) ? Number(r.maxScore) : 0), 0);

/** Same checks as the server, so admins see problems before saving. Returns a translation key or null. */
function validateRows(rows: PartRow[]): string | null {
  if (rows.length === 0) return "asm.err_empty";
  if (rows.length > MAX_PARTS) return "asm.err_too_many";
  for (const r of rows) {
    if (!r.name.trim()) return "asm.err_name";
    if (!/^\d+$/.test(r.maxScore) || Number(r.maxScore) < 1) return "asm.err_whole";
  }
  const names = rows.map((r) => r.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return "asm.err_duplicate";
  if (sumOf(rows) !== 100) return "asm.err_total";
  return null;
}

export default function AssessmentSettings() {
  const { t } = useLanguage();
  const router = useRouter();

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [overrides, setOverrides] = useState<Set<string>>(new Set());
  const [currentTermId, setCurrentTermId] = useState("");
  const [scope, setScope] = useState<string>(SCHOOL_WIDE);
  const [rows, setRows] = useState<PartRow[]>([]);
  // For a class: whether it has its own breakdown (editable) or follows the school-wide one (read-only)
  const [classHasOwn, setClassHasOwn] = useState(false);
  // For a class: the breakdown its current-term scores are entered in, once fixed by its first score
  const [frozenThisTerm, setFrozenThisTerm] = useState<AssessmentPart[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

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
    Promise.all([
      classApi.getAll().catch(() => []),
      assessmentApi.getClassOverrides().catch(() => []),
      sessionApi.getAll().catch(() => []),
    ]).then(([cls, ovr, sessions]) => {
      setClasses(cls);
      setOverrides(new Set(ovr.map((o) => o.classId)));
      const session = sessions.find((s) => s.isCurrent);
      const term = session?.terms?.find((tm) => tm.isCurrent);
      setCurrentTermId(term?.id || "");
    });
  }, []);

  const loadScope = useCallback((classId: string) =>
    assessmentApi.getConfig(classId || undefined)
      .then((config) => {
        setRows(toRows(config.parts?.length ? config.parts : DEFAULT_ASSESSMENT_PARTS));
        setClassHasOwn(!!classId && config.source === "class");
      })
      .catch(() => {
        toast.error(t("asm.load_failed"));
        setRows(toRows(DEFAULT_ASSESSMENT_PARTS));
        setClassHasOwn(false);
      })
      .finally(() => setLoading(false)), [t]);

  useEffect(() => {
    loadScope(scope);
  }, [scope, loadScope]);

  // Whether the selected class is already fixed for the current term
  useEffect(() => {
    if (!scope || !currentTermId) return;
    let cancelled = false;
    assessmentApi.getLayout(scope, currentTermId)
      .then((layout) => {
        if (!cancelled) setFrozenThisTerm(layout.frozen ? layout.parts : null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [scope, currentTermId]);

  const editable = scope === SCHOOL_WIDE || classHasOwn;
  const error = editable ? validateRows(rows) : null;
  const total = sumOf(rows);
  const className = (c: SchoolClass) => `${c.name} ${c.arm || ""}`.trim();

  const updateRow = (index: number, field: "name" | "maxScore", value: string) => {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  };

  const moveRow = (index: number, delta: number) => {
    setRows((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleSave = async () => {
    if (error) return;
    setSaving(true);
    try {
      await assessmentApi.setConfig({
        classId: scope || null,
        components: rows.map((r) => ({ ...(r.key ? { key: r.key } : {}), name: r.name.trim(), maxScore: Number(r.maxScore) })),
      });
      toast.success(t("asm.saved"));
      if (scope) setOverrides((prev) => new Set(prev).add(scope));
      await loadScope(scope);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("asm.save_failed"));
    } finally {
      setSaving(false);
    }
  };

  const handleUseSchoolWide = async () => {
    if (!scope) return;
    setSaving(true);
    try {
      if (overrides.has(scope)) await assessmentApi.clearClassConfig(scope);
      setOverrides((prev) => {
        const next = new Set(prev);
        next.delete(scope);
        return next;
      });
      toast.success(t("asm.reverted"));
      await loadScope(scope);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("asm.save_failed"));
    } finally {
      setSaving(false);
    }
  };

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
          <h1 className="text-3xl font-bold text-[#053d26]">{t("asm.title")}</h1>
          <p className="text-gray-600 text-sm mt-1">{t("asm.subtitle")}</p>
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <label className="block text-sm font-bold text-gray-700">{t("asm.applies_to")}</label>
        <select
          value={scope}
          onChange={(e) => {
            setLoading(true);
            setFrozenThisTerm(null);
            setScope(e.target.value);
          }}
          className="w-full sm:w-80 px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#053d26]"
        >
          <option value={SCHOOL_WIDE}>{t("asm.school_wide")}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {className(c)}{overrides.has(c.id) ? ` — ${t("asm.own")}` : ""}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500">{scope ? t("asm.class_hint") : t("asm.school_hint")}</p>
      </div>

      {loading ? (
        <div className="flex justify-center p-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#053d26]"></div>
        </div>
      ) : (
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-5">
          {scope && frozenThisTerm && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex gap-3">
              <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-900">
                {t("asm.frozen", { parts: frozenThisTerm.map((p) => `${p.name} ${p.maxScore}`).join(", ") })}
              </p>
            </div>
          )}

          {scope && !classHasOwn && (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-gray-700">{t("asm.follows_school")}</p>
              <button
                onClick={() => setClassHasOwn(true)}
                className="shrink-0 px-5 py-2.5 rounded-full bg-[#053d26] text-white text-sm font-bold hover:bg-[#042c1b] transition-colors"
              >
                {t("asm.customise")}
              </button>
            </div>
          )}

          <div className="space-y-3">
            {rows.map((r, i) => (
              <div key={r.key || `new-${i}`} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input value={r.name} maxLength={40} disabled={!editable} placeholder={t("asm.name_ph")}
                  aria-label={t("asm.col_name")}
                  onChange={(e) => updateRow(i, "name", e.target.value)}
                  className="flex-1 min-w-[10rem] h-10 px-3 rounded-xl border border-gray-200 font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#053d26] disabled:bg-gray-100" />
                <input type="number" min={1} max={100} step={1} value={r.maxScore} disabled={!editable}
                  aria-label={t("asm.col_marks")}
                  onChange={(e) => updateRow(i, "maxScore", e.target.value)}
                  className="w-24 h-10 px-3 rounded-xl border border-gray-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#053d26] disabled:bg-gray-100" />
                <span className="text-xs text-gray-500 w-10">{t("asm.marks")}</span>
                {editable && (
                  <div className="flex items-center">
                    <button onClick={() => moveRow(i, -1)} disabled={i === 0} aria-label={t("asm.move_up")}
                      className="p-2 text-gray-400 hover:text-[#053d26] disabled:opacity-30"><ChevronUp className="h-4 w-4" /></button>
                    <button onClick={() => moveRow(i, 1)} disabled={i === rows.length - 1} aria-label={t("asm.move_down")}
                      className="p-2 text-gray-400 hover:text-[#053d26] disabled:opacity-30"><ChevronDown className="h-4 w-4" /></button>
                    {rows.length > 1 && (
                      <button onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))} aria-label={t("asm.remove")}
                        className="p-2 text-gray-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {editable ? (
              <button
                onClick={() => setRows((prev) => [...prev, { name: "", maxScore: "" }])}
                disabled={rows.length >= MAX_PARTS}
                className="flex items-center gap-2 text-sm font-bold text-[#053d26] hover:underline disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> {t("asm.add")}
              </button>
            ) : <span />}
            <span className={`text-sm font-black ${total === 100 ? "text-[#053d26]" : "text-red-600"}`}>
              {t("asm.total", { n: total })}
            </span>
          </div>

          {error && <p className="text-sm font-semibold text-red-600">{t(error)}</p>}

          {editable && (
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
              {scope && (
                <button
                  onClick={handleUseSchoolWide}
                  disabled={saving}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-gray-200 text-gray-700 font-bold hover:bg-gray-50 disabled:opacity-50 transition-colors"
                >
                  <RotateCcw className="h-4 w-4" /> {t("asm.use_school")}
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={saving || !!error}
                className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#053d26] text-white font-bold hover:bg-[#042c1b] disabled:opacity-50 transition-colors"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t("asm.save")}
              </button>
            </div>
          )}

          <p className="text-xs text-gray-500">{t("asm.freeze_note")}</p>
        </div>
      )}
    </div>
  );
}
