"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import toast from "react-hot-toast";
import { CheckCircle2, ListOrdered, Medal, X } from "lucide-react";
import { gradingApi, GradingGuideStatus } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";

// Closing with X only hides it until the admin's next visit (browser session); Skip hides it for the whole school.
const CLOSED_KEY = "leoned_grading_guide_closed";

function closedThisSession() {
  try {
    return sessionStorage.getItem(CLOSED_KEY) === "true";
  } catch {
    return false;
  }
}

// Pop-up pointing school admins to the grading scale and score breakdown pages.
export default function GradingGuidePopup() {
  const { t } = useLanguage();
  const [status, setStatus] = useState<GradingGuideStatus | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (closedThisSession()) return;
    gradingApi.getGuide()
      .then((s) => {
        setStatus(s);
        setOpen(s.show);
      })
      .catch(() => {}); // the pop-up is non-critical
  }, []);

  // Keep the page behind it from scrolling while it's open
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open || !status) return null;

  const handleClose = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(CLOSED_KEY, "true");
    } catch {}
  };

  const handleSkip = () => {
    setOpen(false);
    gradingApi.dismissGuide().catch(() => {
      setOpen(true);
      toast.error(t("guide.skip_failed"));
    });
  };

  const links = [
    { href: "/dashboard/grading", label: t("guide.grading"), icon: Medal, done: status.hasGradingScale },
    { href: "/dashboard/assessment", label: t("guide.breakdown"), icon: ListOrdered, done: status.hasScoreBreakdown },
  ];

  // Rendered on <body> so the overlay covers the whole window, not just the dashboard's content area
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="grading-guide-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-md p-4 animate-in fade-in duration-300"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-[#053d26] to-[#0a5c3a] text-white shadow-2xl p-8 sm:p-10 animate-in zoom-in-95 duration-300">
        <button
          onClick={handleClose}
          aria-label={t("guide.close")}
          className="absolute top-5 right-5 p-2 rounded-full text-green-100 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center mb-6">
          <Medal className="h-8 w-8 text-[#f0a35e]" />
        </div>
        <h2 id="grading-guide-title" className="text-2xl font-bold mb-3 pr-8">{t("guide.title")}</h2>
        <p className="text-green-100 leading-relaxed mb-8">{t("guide.desc")}</p>

        <div className="flex flex-col gap-3">
          {links.map(({ href, label, icon: Icon, done }) => (
            <Link
              key={href}
              href={href}
              onClick={handleClose}
              className={done
                ? "flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl border border-white/30 text-white font-bold hover:bg-white/10 transition-colors"
                : "flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-white text-[#053d26] font-bold hover:bg-green-50 shadow-md transition-colors"}
            >
              {done ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
              {label}
            </Link>
          ))}
          <button
            onClick={handleSkip}
            className="mt-1 px-5 py-2.5 text-sm font-semibold text-green-100 hover:text-white rounded-xl transition-colors"
          >
            {t("guide.skip")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
