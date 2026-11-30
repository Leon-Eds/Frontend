"use client";

import type { GradingRule } from "@/lib/api";
import { sortRules } from "@/lib/grading";
import { useLanguage } from "@/components/LanguageProvider";

/** The printed "Grading Key" row on report cards, built from the school's own bands. */
export default function GradingKey({ rules }: { rules: GradingRule[] }) {
  const { t } = useLanguage();

  return (
    <div className="mt-4 pb-4">
      <h4 className="text-xs font-bold text-[#053d26] mb-2">{t("rc.key")}</h4>
      <div className="flex flex-wrap gap-x-8 gap-y-2 text-[11px] text-gray-600 font-medium">
        {sortRules(rules).map((r) => (
          <div key={r.grade}>
            <span className="font-bold text-[#053d26]">{r.grade}</span> {r.minScore}-{r.maxScore}
            {r.remark ? ` (${r.remark})` : ""}
          </div>
        ))}
      </div>
    </div>
  );
}
