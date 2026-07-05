/**
 * Time utility functions for NextLecture.
 *
 * Formatting helpers that convert 24h time strings into human-friendly display
 * values and calculate time-slot progress for UI indicators.
 */

import { DayName } from "../types/timetable";

// ─── Formatting ───────────────────────────────────────────────────────────────

/**
 * Convert a 24h "HH:mm" string to 12h format.
 *
 * @example formatTime12h("09:10") → "9:10 AM"
 * @example formatTime12h("14:30") → "2:30 PM"
 */
export function formatTime12h(time24: string): string {
  const [hourStr, minStr] = time24.split(":");
  let hour = parseInt(hourStr, 10);
  const minute = minStr;
  const period = hour >= 12 ? "PM" : "AM";

  if (hour === 0) {
    hour = 12;
  } else if (hour > 12) {
    hour -= 12;
  }

  return `${hour}:${minute} ${period}`;
}

/**
 * Format a time range for display.
 *
 * @example formatTimeRange("09:10", "10:10") → "9:10 AM – 10:10 AM"
 */
export function formatTimeRange(start: string, end: string): string {
  return `${formatTime12h(start)} – ${formatTime12h(end)}`;
}

/**
 * Human-readable string for a duration in minutes.
 *
 * @example formatMinutesRemaining(5)   → "5 min"
 * @example formatMinutesRemaining(90)  → "1 hr 30 min"
 * @example formatMinutesRemaining(180) → "in 3 hrs"
 */
export function formatMinutesRemaining(minutes: number): string {
  if (minutes < 1) return "now";

  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);

  if (hrs === 0) {
    return `${mins} min`;
  }

  if (mins === 0) {
    return hrs === 1 ? "1 hr" : `in ${hrs} hrs`;
  }

  return `${hrs} hr ${mins} min`;
}

// ─── Day helpers ──────────────────────────────────────────────────────────────

const DAY_INDEX_MAP: Record<number, DayName> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
};

/**
 * Get the DayName for today. Returns `null` on Sunday.
 */
export function getCurrentDayName(): DayName | null {
  const jsDay = new Date().getDay();
  return DAY_INDEX_MAP[jsDay] ?? null;
}

/**
 * Check whether a given DayName matches today's day.
 */
export function isToday(day: DayName): boolean {
  return getCurrentDayName() === day;
}

// ─── Progress ─────────────────────────────────────────────────────────────────

/**
 * Calculate how far through a time slot we currently are.
 *
 * Returns a value between 0 (slot just started) and 1 (slot just ended).
 * Values outside the slot are clamped.
 *
 * @param start "HH:mm" slot start
 * @param end   "HH:mm" slot end
 * @param now   Optional override for current time
 */
export function getTimeProgress(
  start: string,
  end: string,
  now: Date = new Date()
): number {
  const toMinutes = (t: string): number => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };

  const startMin = toMinutes(start);
  const endMin = toMinutes(end);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (endMin <= startMin) return 0; // guard: bad data
  const progress = (nowMin - startMin) / (endMin - startMin);
  return Math.max(0, Math.min(1, progress));
}
