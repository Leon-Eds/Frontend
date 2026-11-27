import type { StaffDayState } from "@/lib/api";

/** Pill colours and translation keys for each staff attendance state. */
export const staffStatusStyle: Record<StaffDayState, { label: string; pill: string }> = {
  Present: { label: "satt.st.Present", pill: "bg-green-100 text-green-800" },
  Late: { label: "satt.st.Late", pill: "bg-amber-100 text-amber-800" },
  Absent: { label: "satt.st.Absent", pill: "bg-red-100 text-red-700" },
  Excused: { label: "satt.st.Excused", pill: "bg-blue-100 text-blue-800" },
  NotIn: { label: "satt.st.NotIn", pill: "bg-gray-100 text-gray-600" },
  DayOff: { label: "satt.st.DayOff", pill: "bg-gray-50 text-gray-400" },
  NoRecord: { label: "satt.st.NoRecord", pill: "bg-gray-50 text-gray-400" },
};

/** YYYY-MM-DD in the device's time zone. */
export const localDateStr = (d: Date = new Date()) => d.toLocaleDateString("en-CA");

/** Shift a YYYY-MM-DD date by whole days. */
export const shiftDate = (dateStr: string, days: number) => {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localDateStr(d);
};

export const formatTime = (iso: string | null | undefined, locale: string) =>
  iso ? new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true }) : "—";

export const formatDay = (dateStr: string, locale: string) =>
  new Date(`${dateStr}T00:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });

/** Save a downloaded PDF blob under a file name. */
export const saveBlob = (blob: Blob, fileName: string) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};
