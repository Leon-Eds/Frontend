"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSchoolBrand, schoolLogo } from "./useSchoolBrand";

/**
 * The browser tab shows the school, not LeonEd: its crest as the tab icon and
 * "<page title> · <school>" as the title (the page title is the page's main heading).
 */
export default function SchoolTabBranding() {
  const brand = useSchoolBrand();
  const pathname = usePathname();
  const name = brand?.name || "";
  const crest = schoolLogo(brand);

  // Title: follow the page's heading, which appears once the page has loaded its data
  useEffect(() => {
    if (!name) return;
    const original = document.title;
    let frame = 0;
    const apply = () => {
      frame = 0;
      const heading = document.querySelector("main h1")?.textContent?.trim();
      const next = heading && heading !== name ? `${heading} · ${name}` : name;
      if (document.title !== next) document.title = next;
    };
    apply();
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(apply);
    });
    const main = document.querySelector("main");
    if (main) observer.observe(main, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      document.title = original;
    };
  }, [name, pathname]);

  // Tab icon: the school's crest while inside the dashboard
  useEffect(() => {
    if (!crest) return;
    const link = document.createElement("link");
    link.rel = "icon";
    link.href = crest;
    link.dataset.schoolIcon = "true";
    // The app's own icons are parked (rel changed) so the crest is the only one; Next.js may add
    // them back on navigation, so park any that appear. All are restored when leaving.
    const parked = new Map<HTMLLinkElement, string>();
    const park = () => {
      document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]:not([data-school-icon])').forEach((el) => {
        parked.set(el, el.rel);
        el.rel = "x-icon-parked";
      });
    };
    park();
    document.head.appendChild(link);
    const observer = new MutationObserver(park);
    observer.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["rel"] });
    return () => {
      observer.disconnect();
      link.remove();
      parked.forEach((rel, el) => (el.rel = rel));
    };
  }, [crest]);

  return null;
}
