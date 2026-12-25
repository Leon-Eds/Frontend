import { useSyncExternalStore } from "react";

/** Festive decorations show from 1 December to 6 January, unless a school turns them off. */
export type FestiveMode = "auto" | "off";

export function inFestiveSeason(d: Date = new Date()): boolean {
  const month = d.getMonth();
  return month === 11 || (month === 0 && d.getDate() <= 6);
}

/** The year the current (or last) season started in, e.g. 2026 for 3 January 2027 */
export function festiveSeasonYear(d: Date = new Date()): number {
  return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
}

export function festiveMode(value: unknown): FestiveMode {
  return value === "off" ? "off" : "auto";
}

const noop = () => () => {};

/** True during the festive season. Always false on the server, so pages render the same before hydration. */
export function useFestiveSeason(): boolean {
  return useSyncExternalStore(noop, () => inFestiveSeason(), () => false);
}
