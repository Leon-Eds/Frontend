"use client";

import { useSyncExternalStore } from "react";
import { schoolApi, sessionApi } from "@/lib/api";
import { festiveMode, useFestiveSeason, type FestiveMode } from "@/lib/festive";

/**
 * The signed-in user's school: name, logo, motto, colour and the current session and term.
 * Shown across the dashboard so the app feels like the school's own. Cached per school in
 * localStorage so it paints at once, then refreshed from the API once per page load (and again
 * when Settings fires "leoned_brand_refresh").
 */
export interface SchoolBrand {
  schoolId: string;
  name: string;
  logoUrl: string;
  motto: string;
  /** City and state, else the address */
  place: string;
  primaryColor: string;
  /** Festive season decorations: "auto" (1 Dec - 6 Jan) or "off" */
  festive?: FestiveMode;
  session: string;
  term: { number: string; startDate: string; endDate: string } | null;
}

const REFRESH_EVENT = "leoned_brand_refresh";
const cacheKey = (sId: string) => `leoned_brand_${sId}`;

let brand: SchoolBrand | null = null;
let loadedFor: string | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** The parts of the stored user and the school record this file reads */
type StoredUser = { role?: string; schoolId?: string; SchoolId?: string; school?: { id?: string }; schoolName?: string; schoolTheme?: Record<string, string> };
type SchoolRecord = { name?: string; logoUrl?: string; motto?: string; city?: string; state?: string; address?: string; schoolTheme?: { primaryColor?: string; festive?: string } | null };

function currentUser(): { sId: string; role: string; user: StoredUser } | null {
  try {
    const user: StoredUser | null = JSON.parse(localStorage.getItem("leoned_user") || "null");
    if (!user) return null;
    const role = String(user.role || "").toLowerCase();
    const sId = user.schoolId || user.SchoolId || user.school?.id || "";
    if (!sId || role === "superadmin") return null;
    return { sId, role, user };
  } catch {
    return null;
  }
}

function publish(next: SchoolBrand | null) {
  brand = next;
  listeners.forEach((fn) => fn());
}

/** Put the school's colour on the page and remember it for the next load's theme script */
function applyColour(color: string, user: StoredUser) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return;
  const root = document.documentElement;
  if (root.style.getPropertyValue("--theme-primary").trim().toLowerCase() !== color.toLowerCase()) {
    root.style.setProperty("--theme-primary", color);
    root.style.setProperty("--theme-secondary", color);
  }
  if (user && user.schoolTheme?.primaryColor !== color) {
    user.schoolTheme = { ...(user.schoolTheme || {}), primaryColor: color, secondaryColor: color };
    localStorage.setItem("leoned_user", JSON.stringify(user));
  }
}

async function load(force = false) {
  const me = currentUser();
  if (!me) {
    loadedFor = null;
    publish(null);
    return;
  }
  if (loadedFor !== me.sId) {
    loadedFor = me.sId;
    try {
      publish(JSON.parse(localStorage.getItem(cacheKey(me.sId)) || "null"));
    } catch {
      publish(null);
    }
  } else if (!force) {
    return;
  }
  if (inflight) return inflight;

  inflight = (async () => {
    const [school, sessions] = await Promise.all([
      schoolApi.getById(me.sId).catch(() => null) as Promise<SchoolRecord | null>,
      // Scanner staff can't read sessions; they don't need the term either
      me.role === "attendanceofficer" ? Promise.resolve([]) : sessionApi.getAll().catch(() => []),
    ]);
    if (!school) return;
    const current = sessions.find((s) => s.isCurrent);
    const term = current?.terms?.find((t) => t.isCurrent);
    const place = [school.city, school.state].filter(Boolean).join(", ") || school.address || "";
    const next: SchoolBrand = {
      schoolId: me.sId,
      name: school.name || me.user.schoolName || "",
      logoUrl: school.logoUrl || "",
      motto: (school.motto || "").trim(),
      place,
      primaryColor: school.schoolTheme?.primaryColor || "",
      festive: festiveMode(school.schoolTheme?.festive),
      session: current?.name || "",
      term: term ? { number: String(term.termNumber), startDate: term.startDate, endDate: term.endDate } : null,
    };
    // Signed out (or switched school) while loading
    if (currentUser()?.sId !== me.sId) return;
    localStorage.setItem(cacheKey(me.sId), JSON.stringify(next));
    if (next.primaryColor) applyColour(next.primaryColor, me.user);
    publish(next);
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

if (typeof window !== "undefined") {
  window.addEventListener(REFRESH_EVENT, () => void load(true));
}

/** Ask every brand consumer to refetch, e.g. after the school profile is saved */
export function refreshSchoolBrand() {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  void load();
  return () => {
    listeners.delete(onChange);
  };
}

const snapshot = () => (brand && brand.schoolId === loadedFor ? brand : null);

export function useSchoolBrand(): SchoolBrand | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** True when festive decorations should show in the dashboard: in season, unless the school turned them off */
export function useFestive(): boolean {
  const season = useFestiveSeason();
  const b = useSchoolBrand();
  return season && b?.festive !== "off";
}

/** Week of the term (1-based) while today falls inside it */
export function termWeek(term: SchoolBrand["term"]): number | null {
  if (!term?.startDate) return null;
  const start = new Date(term.startDate).getTime();
  const end = term.endDate ? new Date(term.endDate).getTime() : Infinity;
  const now = Date.now();
  if (Number.isNaN(start) || now < start || now > end) return null;
  return Math.floor((now - start) / (7 * 24 * 3600 * 1000)) + 1;
}

/** The school's logo, unless it is the LeonEd placeholder */
export function schoolLogo(b: SchoolBrand | null): string {
  const url = b?.logoUrl || "";
  return url && !url.endsWith("/logo.png") ? url : "";
}
