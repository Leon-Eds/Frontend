import type { AssessmentPart } from "@/lib/api";

// The original layout. Its keys match the score fields older results carry (firstCA/secondCA/exam).
export const DEFAULT_ASSESSMENT_PARTS: AssessmentPart[] = [
  { key: "firstCA", name: "CA1", maxScore: 20 },
  { key: "secondCA", name: "CA2", maxScore: 20 },
  { key: "exam", name: "Exam", maxScore: 60 },
];

/** A subject score as the API returns it: a breakdown, componentScores, or the old fields. */
type BreakdownItem = { key: string; name: string; maxScore: number; score: number | null };
type ScoreLike = {
  breakdown?: BreakdownItem[];
  componentScores?: Record<string, number | null> | null;
  [field: string]: unknown;
};

/** Marks per part while editing; "" is a blank cell. */
export type Marks = Record<string, number | "">;

// Older responses spell the default parts differently
const LEGACY_ALIASES: Record<string, string[]> = {
  firstCA: ["firstCA", "ca1"],
  secondCA: ["secondCA", "ca2"],
  exam: ["exam", "examScore"],
};

/** The parts a response was built with, or the default layout for older data. */
export function partsOf(data: unknown): AssessmentPart[] {
  const d = data as { components?: unknown; assessmentComponents?: unknown } | null | undefined;
  const parts = d?.components ?? d?.assessmentComponents;
  return Array.isArray(parts) && parts.length > 0 ? (parts as AssessmentPart[]) : DEFAULT_ASSESSMENT_PARTS;
}

/** A score's mark for one part: its breakdown, its componentScores, or the old fields. */
export function markOf(score: ScoreLike | null | undefined, key: string): number | null {
  const fromBreakdown = Array.isArray(score?.breakdown) ? score.breakdown.find((b) => b.key === key) : undefined;
  if (fromBreakdown) return fromBreakdown.score ?? null;
  const stored = score?.componentScores;
  if (stored && typeof stored === "object" && key in stored) {
    const v = stored[key];
    return v === null || v === undefined ? null : Number(v);
  }
  for (const alias of LEGACY_ALIASES[key] || []) {
    const v = score?.[alias];
    if (v !== null && v !== undefined && v !== "") return Number(v);
  }
  return null;
}

export function marksFromScore(score: ScoreLike | null | undefined, parts: AssessmentPart[]): Marks {
  const marks: Marks = {};
  for (const p of parts) {
    const v = markOf(score, p.key);
    marks[p.key] = v === null ? "" : v;
  }
  return marks;
}

export function totalOf(marks: Marks): number {
  return Object.values(marks).reduce<number>((sum, v) => sum + (v === "" ? 0 : Number(v)), 0);
}

export const isBlank = (marks: Marks) => Object.values(marks).every((v) => v === "");
export const isIncomplete = (marks: Marks) => Object.values(marks).some((v) => v === "");

/** Keep a typed mark within 0 and the part's maximum. */
export function clampMark(value: string, part: AssessmentPart): number | "" {
  if (value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return Math.min(Math.max(n, 0), part.maxScore);
}

/** Marks as sent to the API: blanks become null. */
export function toComponentScores(marks: Marks): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const [key, v] of Object.entries(marks)) out[key] = v === "" ? null : Number(v);
  return out;
}

/** Parts for a student's result: from the result itself, else a subject's breakdown, else the default. */
export function partsOfResult(result: unknown, subjects: ScoreLike[] = []): AssessmentPart[] {
  const r = result as { assessmentComponents?: unknown; components?: unknown } | null | undefined;
  if (Array.isArray(r?.assessmentComponents) || Array.isArray(r?.components)) return partsOf(r);
  const withBreakdown = subjects.find((s) => Array.isArray(s?.breakdown) && s.breakdown.length > 0);
  if (withBreakdown?.breakdown) return withBreakdown.breakdown.map((b) => ({ key: b.key, name: b.name, maxScore: b.maxScore }));
  return DEFAULT_ASSESSMENT_PARTS;
}
