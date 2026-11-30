import { useEffect, useState } from "react";
import { gradingApi, GradingRule } from "@/lib/api";

// Same as the backend's built-in scale, used until the school's own rules load
export const DEFAULT_GRADING_RULES: GradingRule[] = [
  { grade: "A", minScore: 70, maxScore: 100, remark: "Excellent" },
  { grade: "B", minScore: 60, maxScore: 69, remark: "Very Good" },
  { grade: "C", minScore: 50, maxScore: 59, remark: "Good" },
  { grade: "D", minScore: 45, maxScore: 49, remark: "Fair" },
  { grade: "E", minScore: 40, maxScore: 44, remark: "Pass" },
  { grade: "F", minScore: 0, maxScore: 39, remark: "Fail" },
];

/** Band for a total. Boundaries are whole numbers, so the total is rounded first (as on the server). */
export function bandFor(rules: GradingRule[], total: number): GradingRule | undefined {
  const score = Math.round(Number(total) || 0);
  return rules.find((r) => score >= r.minScore && score <= r.maxScore);
}

export function gradeFor(rules: GradingRule[], total: number): string {
  const band = bandFor(rules, total);
  if (band) return band.grade;
  const lowest = [...rules].sort((a, b) => a.minScore - b.minScore)[0];
  return lowest?.grade || "F";
}

export function remarkFor(rules: GradingRule[], total: number): string {
  return bandFor(rules, total)?.remark || "";
}

/** Whether a total falls in the school's top band (used for "excellent" highlights). */
export function isTopBand(rules: GradingRule[], total: number): boolean {
  const top = [...rules].sort((a, b) => b.minScore - a.minScore)[0];
  return !!top && Math.round(Number(total) || 0) >= top.minScore;
}

/** Highest band first, as grading keys are printed. */
export function sortRules(rules: GradingRule[]): GradingRule[] {
  return [...rules].sort((a, b) => b.minScore - a.minScore);
}

/**
 * The scale that applies to a class (its own, else the school-wide one), or the school-wide
 * scale when no class is given. Falls back to the defaults for roles that can't read the rules.
 */
export function useGradingRules(classId?: string | null): GradingRule[] {
  const [rules, setRules] = useState<GradingRule[]>(DEFAULT_GRADING_RULES);

  useEffect(() => {
    let cancelled = false;
    gradingApi.getRules(classId || undefined)
      .then((r) => {
        if (!cancelled && Array.isArray(r) && r.length > 0) setRules(sortRules(r));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [classId]);

  return rules;
}
