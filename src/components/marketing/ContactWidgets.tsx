"use client";

import { useEffect } from "react";
import { useMk } from "./useMk";

/** Smartsupp chat code (Smartsupp > Settings > Chat box > Chat code). No key, no chat box. */
const SMARTSUPP_KEY = process.env.NEXT_PUBLIC_SMARTSUPP_KEY?.trim();
/** WhatsApp number with country code, e.g. 2348012345678. No number, no button. */
const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "").replace(/\D/g, "");

type SmartsuppFn = ((...args: unknown[]) => void) & { _?: unknown[][] };

declare global {
  interface Window {
    smartsupp?: SmartsuppFn;
    _smartsupp?: { key?: string };
  }
}

/** Smartsupp's own loader, as a function: queues calls until the widget script arrives. */
function loadSmartsupp(key: string) {
  if (window.smartsupp) return;
  window._smartsupp = window._smartsupp || {};
  window._smartsupp.key = key;
  const queue: SmartsuppFn = (...args: unknown[]) => {
    queue._!.push(args);
  };
  queue._ = [];
  window.smartsupp = queue;
  const script = document.createElement("script");
  script.async = true;
  script.charset = "utf-8";
  script.src = "https://www.smartsuppchat.com/loader.js?";
  document.head.appendChild(script);
}

export function whatsappLink(text: string): string | null {
  return WHATSAPP_NUMBER ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}` : null;
}

/** Opens the live chat, or WhatsApp, or an email if neither is set up. */
export function openLiveChat(whatsappText: string) {
  if (SMARTSUPP_KEY && window.smartsupp) {
    window.smartsupp("chat:show");
    window.smartsupp("chat:open");
    return;
  }
  const wa = whatsappLink(whatsappText);
  if (wa) window.open(wa, "_blank", "noopener");
  else window.location.href = "mailto:admin@leoned.ng";
}

/**
 * Smartsupp live chat (bottom right) and a WhatsApp button (bottom left, above back-to-top),
 * on the public marketing pages only: the chat box hides again when the visitor moves on to
 * login or a dashboard.
 */
export function ContactWidgets() {
  const { t } = useMk();

  useEffect(() => {
    if (!SMARTSUPP_KEY) return;
    loadSmartsupp(SMARTSUPP_KEY);
    window.smartsupp?.("chat:show");
    return () => window.smartsupp?.("chat:hide");
  }, []);

  const wa = whatsappLink(t("mk.whatsapp.prefill"));
  if (!wa) return null;

  return (
    <a className="wa-float" href={wa} target="_blank" rel="noopener noreferrer" aria-label={t("mk.whatsapp.label")} title={t("mk.whatsapp.label")}>
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false">
        <path
          fill="currentColor"
          d="M16.04 3C8.86 3 3.02 8.83 3.02 16c0 2.29.6 4.53 1.74 6.5L3 29l6.68-1.75A13 13 0 0 0 16.04 29C23.2 29 29.05 23.17 29.05 16S23.2 3 16.04 3Zm0 23.8c-1.98 0-3.92-.53-5.61-1.53l-.4-.24-3.97 1.04 1.06-3.86-.26-.4A10.76 10.76 0 0 1 5.2 16c0-5.96 4.86-10.8 10.84-10.8 5.97 0 10.83 4.84 10.83 10.8 0 5.95-4.86 10.8-10.83 10.8Zm5.94-8.09c-.33-.16-1.93-.95-2.23-1.06-.3-.11-.52-.16-.73.16-.22.33-.84 1.06-1.03 1.27-.19.22-.38.25-.7.08-.33-.16-1.38-.5-2.62-1.6a9.8 9.8 0 0 1-1.82-2.25c-.19-.33-.02-.5.14-.67.15-.14.33-.38.49-.57.16-.19.22-.33.33-.54.1-.22.05-.41-.03-.57-.08-.16-.73-1.76-1-2.41-.27-.63-.53-.55-.73-.56h-.62c-.22 0-.57.08-.87.41-.3.33-1.14 1.11-1.14 2.71s1.17 3.15 1.33 3.36c.16.22 2.3 3.5 5.56 4.9.78.34 1.39.54 1.86.69.78.25 1.5.21 2.06.13.63-.1 1.93-.79 2.2-1.55.27-.76.27-1.41.19-1.55-.08-.13-.3-.21-.62-.38Z"
        />
      </svg>
    </a>
  );
}
