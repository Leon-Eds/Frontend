"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import { messagingApi, type MessagingSettings as Settings } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";

/** School admin switches: student replies to admins, and parent emails about new messages. Each saves at once. */
export default function MessagingSettings({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saving, setSaving] = useState<keyof Settings | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    messagingApi
      .getSettings()
      .then(setSettings)
      .catch((err) => setStatus({ ok: false, text: err instanceof Error ? err.message : t("msg.load_failed") }));
  }, [t]);

  const toggle = async (key: keyof Settings, value: boolean) => {
    if (!settings) return;
    const before = settings;
    setSettings({ ...settings, [key]: value });
    setSaving(key);
    setStatus(null);
    try {
      setSettings(await messagingApi.updateSettings({ [key]: value }));
      setStatus({ ok: true, text: t("set.msg.saved") });
    } catch (err) {
      setSettings(before);
      setStatus({ ok: false, text: err instanceof Error ? err.message : t("set.msg.save_failed") });
    } finally {
      setSaving(null);
    }
  };

  const rows: { key: keyof Settings; title: string; desc: string }[] = [
    { key: "studentRepliesToAdmin", title: t("set.msg.replies"), desc: t("set.msg.replies_d") },
    { key: "parentEmails", title: t("set.msg.emails"), desc: t("set.msg.emails_d") },
  ];

  return (
    <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2">
      <div className="flex justify-between items-center mb-2">
        <h2 className="text-2xl font-bold text-gray-900">{t("set.msg.title")}</h2>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1" aria-label={t("msg.close")}>
          <X className="h-5 w-5" />
        </button>
      </div>
      <p className="text-sm text-gray-500 mb-8 max-w-xl">{t("set.msg.intro")}</p>

      {!settings ? (
        status ? null : <Loader2 className="h-6 w-6 animate-spin text-[#053d26]" />
      ) : (
        <div className="max-w-xl rounded-2xl border border-gray-200 divide-y divide-gray-100">
          {rows.map((row) => (
            <label key={row.key} className="flex items-center justify-between gap-4 p-5 cursor-pointer">
              <div>
                <h4 className="font-bold text-gray-900 text-sm">{row.title}</h4>
                <p className="text-xs text-gray-500 mt-1">{row.desc}</p>
              </div>
              {saving === row.key ? (
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#053d26]" />
              ) : (
                <input
                  type="checkbox"
                  checked={settings[row.key]}
                  disabled={saving !== null}
                  onChange={(e) => toggle(row.key, e.target.checked)}
                  className="h-5 w-5 shrink-0 accent-[#053d26]"
                />
              )}
            </label>
          ))}
        </div>
      )}

      {status && (
        <p className={`mt-4 flex items-center gap-2 text-sm ${status.ok ? "text-green-700" : "text-red-700"}`}>
          {status.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />} {status.text}
        </p>
      )}
    </div>
  );
}
