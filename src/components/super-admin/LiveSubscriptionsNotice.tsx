"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Loader2 } from "lucide-react";
import { paymentApi } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";

/**
 * Subscriptions are retired, but schools that subscribed on Paystack would keep being charged
 * until their subscription is cancelled there. Shows only while any are still live.
 */
export default function LiveSubscriptionsNotice() {
  const { t } = useLanguage();
  const [live, setLive] = useState<{ count: number; schools: { id: string; name: string }[] } | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    paymentApi.getLiveSubscriptions().then(setLive).catch(() => {});
  }, []);

  if (!live || live.count === 0) return null;

  const cancelAll = async () => {
    setCancelling(true);
    try {
      const result = await paymentApi.retireSubscriptions();
      if (result.failed.length) {
        toast.error(t("subs.some_failed", { n: result.failed.length, names: result.failed.map((f) => f.name).join(", ") }));
      } else {
        toast.success(t("subs.cancelled", { n: result.cancelled }));
      }
      setLive(await paymentApi.getLiveSubscriptions());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("subs.failed"));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-start gap-4">
        <div className="rounded-2xl bg-amber-100 p-3 text-amber-700">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-gray-900">{t("subs.title", { n: live.count })}</h3>
          <p className="text-sm text-gray-600 mt-1">{t("subs.desc")}</p>
          <p className="text-xs text-gray-500 mt-2">{live.schools.map((s) => s.name).join(", ")}</p>
        </div>
      </div>
      <button
        onClick={cancelAll}
        disabled={cancelling}
        className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-3 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-60"
      >
        {cancelling && <Loader2 className="h-4 w-4 animate-spin" />}
        {t("subs.cancel_all")}
      </button>
    </div>
  );
}
