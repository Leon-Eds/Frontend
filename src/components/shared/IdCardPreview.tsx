"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Download, Loader2, Lock, X } from "lucide-react";
import { downloadIdCard } from "@/lib/id-cards";
import { useLanguage } from "@/components/LanguageProvider";

/**
 * A watermarked ID card image from the server. The QR code in it doesn't scan, so the
 * preview can't be printed and used as a real card.
 */
export function IdCardPreview({ load, alt }: { load: () => Promise<Blob>; alt: string }) {
  const { t } = useLanguage();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    load()
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : t("idc.preview_failed")));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // load is recreated by callers on every render; the card only needs fetching once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-red-100 bg-red-50 p-8 text-center text-sm text-red-700">
        <AlertCircle className="h-6 w-6" />
        {error}
      </div>
    );
  }
  if (!url) {
    return (
      <div className="flex aspect-[712/556] w-full items-center justify-center rounded-2xl bg-gray-50">
        <Loader2 className="h-6 w-6 animate-spin text-[#053d26]" />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- a blob URL, not something next/image can optimise
  return <img src={url} alt={alt} className="w-full rounded-2xl border border-gray-100 bg-gray-50 select-none" draggable={false} onContextMenu={(e) => e.preventDefault()} />;
}

/** The preview in a dialog, with an optional action row (e.g. a download button for admins). */
export function IdCardPreviewModal({
  title,
  load,
  onClose,
  footer,
}: {
  title: string;
  load: () => Promise<Blob>;
  onClose: () => void;
  footer?: React.ReactNode;
}) {
  const { t } = useLanguage();
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-[2rem] bg-white p-5 sm:p-8 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{title}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500">
              <Lock className="h-3.5 w-3.5" />
              {t("idc.preview_note")}
            </p>
          </div>
          <button onClick={onClose} aria-label={t("common.close")} className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>
        <IdCardPreview load={load} alt={title} />
        {footer && <div className="mt-5 flex flex-wrap items-center justify-end gap-3">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/**
 * What school admins see for anyone's card: the preview, and a download that works once the
 * card is paid for this session (or the super admin has turned downloads on for the school).
 */
export function AdminIdCardModal({
  title,
  loadPreview,
  downloadPdf,
  fileName,
  onClose,
}: {
  title: string;
  loadPreview: () => Promise<Blob>;
  downloadPdf: () => Promise<Blob>;
  fileName: string;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState("");

  const download = async () => {
    setDownloading(true);
    setMessage("");
    try {
      if ((await downloadIdCard(downloadPdf, fileName)) === "locked") setMessage(t("idc.locked"));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t("idc.preview_failed"));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <IdCardPreviewModal
      title={title}
      load={loadPreview}
      onClose={onClose}
      footer={
        <>
          {message && (
            <p className="mr-auto flex items-center gap-1.5 text-sm font-medium text-amber-700">
              <Lock className="h-4 w-4 shrink-0" />
              {message}
            </p>
          )}
          <button
            onClick={download}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#053d26] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#042c1b] disabled:opacity-60"
          >
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {t("idc.download")}
          </button>
        </>
      }
    />
  );
}
