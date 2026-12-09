"use client";

import { useEffect, useState } from "react";
import { messagingApi, MESSAGES_READ_EVENT } from "@/lib/api";

/** How many conversations have unread messages. Super admins aren't in a school, so they get 0. */
export function useUnreadMessages(): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let isSchoolMember = false;
    try {
      const user = JSON.parse(localStorage.getItem("leoned_user") || "null");
      isSchoolMember = !!user && user.role?.toLowerCase() !== "superadmin";
    } catch {}
    if (!isSchoolMember) return;

    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      messagingApi.getUnreadCount().then(setCount).catch(() => {});
    };
    refresh();
    const interval = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    window.addEventListener(MESSAGES_READ_EVENT, refresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(MESSAGES_READ_EVENT, refresh);
    };
  }, []);

  return count;
}
