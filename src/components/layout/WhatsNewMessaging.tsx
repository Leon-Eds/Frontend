"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { MessageSquare, X } from "lucide-react";
import { whatsNewApi } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";

const KEY = "messaging" as const;
// Closing with X only hides it until the next visit (browser session); Skip and Try it hide it for good.
const CLOSED_KEY = "leoned_whats_new_messaging_closed";
const MESSAGES_PATH = "/dashboard/messages";

type Audience = "admin" | "teacher" | "bursar" | "officer" | "student";

function audienceFor(role: string | undefined): Audience | null {
  const r = (role || "").toLowerCase();
  if (r === "superadmin") return null; // super admins aren't in a school
  if (r === "teacher" || r === "faculty") return "teacher";
  if (r === "student" || r === "parent" || r === "guardian") return "student";
  if (r === "bursar") return "bursar";
  if (r === "attendanceofficer") return "officer";
  return "admin";
}

function closedThisSession() {
  try {
    return sessionStorage.getItem(CLOSED_KEY) === "true";
  } catch {
    return false;
  }
}

/** Another pop-up (session set-up, grading guide...) is open: wait so they don't stack. */
const otherDialogOpen = () => !!document.querySelector('[role="dialog"][aria-modal="true"]:not([data-whats-new])');

/** "What's new" pop-up introducing Messages, with wording for each role. */
export default function WhatsNewMessaging() {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const [audience, setAudience] = useState<Audience | null>(null);
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (closedThisSession()) return;
    let who: Audience | null = null;
    try {
      who = audienceFor(JSON.parse(localStorage.getItem("leoned_user") || "{}").role);
    } catch {}
    if (!who) return;
    whatsNewApi
      .getPending()
      .then((keys) => {
        if (!keys.includes(KEY)) return;
        setAudience(who);
        setPending(true);
      })
      .catch(() => {}); // non-critical
  }, []);

  // Show once nothing else is open, and never on the Messages page itself
  useEffect(() => {
    if (!pending || open || pathname.startsWith(MESSAGES_PATH)) return;
    const tryOpen = () => {
      if (!otherDialogOpen()) setOpen(true);
    };
    const first = setTimeout(tryOpen, 800);
    const timer = setInterval(tryOpen, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [pending, open, pathname]);

  // Keep the page behind it from scrolling while it's open
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open || !audience || pathname.startsWith(MESSAGES_PATH)) return null;

  const finish = () => {
    setOpen(false);
    setPending(false);
    whatsNewApi.dismiss(KEY).catch(() => {
      setPending(true);
      toast.error(t("wn.skip_failed"));
    });
  };

  const handleClose = () => {
    setOpen(false);
    setPending(false);
    try {
      sessionStorage.setItem(CLOSED_KEY, "true");
    } catch {}
  };

  const handleTry = () => {
    finish();
    router.push(MESSAGES_PATH);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-messaging-title"
      data-whats-new
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-md p-4 animate-in fade-in duration-300"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-[#053d26] to-[#0a5c3a] text-white shadow-2xl p-8 sm:p-10 animate-in zoom-in-95 duration-300">
        <button
          onClick={handleClose}
          aria-label={t("msg.close")}
          className="absolute top-5 right-5 p-2 rounded-full text-green-100 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <span className="inline-block mb-5 rounded-full bg-[#f0a35e]/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#f0a35e]">
          {t("wn.badge")}
        </span>
        <div className="w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center mb-6">
          <MessageSquare className="h-8 w-8 text-[#f0a35e]" />
        </div>
        <h2 id="whats-new-messaging-title" className="text-2xl font-bold mb-3 pr-8">{t("wn.msg.title")}</h2>
        <p className="text-green-100 leading-relaxed mb-3">{t("wn.msg.desc")}</p>
        <p className="text-green-100 leading-relaxed mb-8">{t(`wn.msg.${audience}`)}</p>

        <div className="flex flex-col gap-3">
          <button
            onClick={handleTry}
            className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-white text-[#053d26] font-bold hover:bg-green-50 shadow-md transition-colors"
          >
            <MessageSquare className="h-5 w-5" />
            {t("wn.msg.try")}
          </button>
          <button
            onClick={finish}
            className="mt-1 px-5 py-2.5 text-sm font-semibold text-green-100 hover:text-white rounded-xl transition-colors"
          >
            {t("wn.skip")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
