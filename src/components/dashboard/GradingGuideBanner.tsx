"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { CheckCircle2, ListOrdered, Medal, X } from "lucide-react";
import { gradingApi, GradingGuideStatus } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";

// Points school admins to the grading scale and score breakdown pages until someone at the school skips it.
export default function GradingGuideBanner() {
  const { t } = useLanguage();
  const [status, setStatus] = useState<GradingGuideStatus | null>(null);

  useEffect(() => {
    gradingApi.getGuide()
      .then(setStatus)
      .catch(() => {}); // the banner is non-critical
  }, []);

  if (!status?.show) return null;

  const handleSkip = () => {
    const previous = status;
    setStatus({ ...status, show: false, dismissed: true });
    gradingApi.dismissGuide().catch(() => {
      setStatus(previous);
      toast.error(t("guide.skip_failed"));
    });
  };

  const links = [
    { href: "/dashboard/grading", label: t("guide.grading"), icon: Medal, done: status.hasGradingScale },
    { href: "/dashboard/assessment", label: t("guide.breakdown"), icon: ListOrdered, done: status.hasScoreBreakdown },
  ];

  return (
    <div className="relative bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-3xl p-6 pr-12 flex flex-col gap-4 shadow-sm animate-in slide-in-from-top duration-500">
      <button
        onClick={handleSkip}
        aria-label={t("guide.skip")}
        className="absolute top-4 right-4 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-white/60 transition-colors"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-start gap-4">
        <div className="p-3 bg-[#053d26]/10 rounded-2xl text-[#053d26] shrink-0">
          <Medal className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-gray-900 mb-1">{t("guide.title")}</h3>
          <p className="text-sm text-gray-600 max-w-3xl">{t("guide.desc")}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:pl-16">
        {links.map(({ href, label, icon: Icon, done }) => (
          <Link
            key={href}
            href={href}
            className={done
              ? "flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-green-200 text-[#053d26] font-bold text-sm hover:bg-green-50 transition-colors"
              : "flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#053d26] text-white font-bold text-sm hover:bg-[#042e1d] shadow-sm transition-colors"}
          >
            {done ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
            {label}
          </Link>
        ))}
        <button
          onClick={handleSkip}
          className="px-4 py-2.5 text-sm font-bold text-gray-500 hover:bg-white/60 rounded-xl transition-colors"
        >
          {t("guide.skip")}
        </button>
      </div>
    </div>
  );
}
