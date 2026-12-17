"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { analyticsApi } from "@/lib/api";

/** Signed-in areas aren't "website visits"; their people show up in the dashboards instead. */
const PRIVATE_PREFIXES = ["/dashboard", "/super-admin"];

function isSuperAdmin(): boolean {
  try {
    return JSON.parse(localStorage.getItem("leoned_user") || "{}").role === "SuperAdmin";
  } catch {
    return false;
  }
}

/**
 * Counts one page view each time a public page is shown. Nothing is stored on the visitor's
 * device; the backend counts unique visitors with a daily-changing hash and never keeps the IP.
 */
export default function VisitorTracker() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);
  const firstView = useRef(true);

  useEffect(() => {
    if (!pathname || pathname === lastPath.current) return;
    lastPath.current = pathname;
    const landing = firstView.current;
    firstView.current = false;
    if (PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
    if (navigator.webdriver || isSuperAdmin()) return;

    // Where the visitor came from only matters for the page they landed on
    let referrer: string | undefined;
    let utmSource: string | undefined;
    if (landing) {
      try {
        const ref = document.referrer ? new URL(document.referrer) : null;
        if (ref && ref.host !== window.location.host) referrer = ref.href;
      } catch {}
      const params = new URLSearchParams(window.location.search);
      utmSource = params.get("utm_source") || params.get("ref") || undefined;
    }

    analyticsApi.trackPageView({ path: pathname, referrer, utmSource });
  }, [pathname]);

  return null;
}
