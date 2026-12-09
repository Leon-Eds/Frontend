"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "leoned_sidebar_collapsed";
const EVENT = "leoned_sidebar_collapsed_changed";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const read = () => localStorage.getItem(KEY) === "1";

/** Whether the desktop sidebar is collapsed to icons. Saved per browser; open by default. */
export function useSidebarCollapsed(): [boolean, (collapsed: boolean) => void] {
  const collapsed = useSyncExternalStore(subscribe, read, () => false);
  const set = useCallback((value: boolean) => {
    localStorage.setItem(KEY, value ? "1" : "0");
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [collapsed, set];
}
