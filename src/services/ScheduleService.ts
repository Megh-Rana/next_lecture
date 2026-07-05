/**
 * ScheduleService — The BRAIN of NextLecture.
 *
 * Determines the current lecture, the next upcoming lecture, and resolves
 * batch-specific labs into display-ready ResolvedLecture objects.
 */

import {
  Timetable,
  DayName,
  DaySchedule,
  ScheduleEntry,
  TheoryEntry,
  LabEntry,
  ResolvedLecture,
  TimeSlot,
  ALL_DAYS,
} from "../types/timetable";

// ─── Time helpers ─────────────────────────────────────────────────────────────

/**
 * Parse an "HH:mm" string into numeric hours and minutes.
 */
export function parseTime(timeStr: string): { hours: number; minutes: number } {
  const [h, m] = timeStr.split(":").map(Number);
  return { hours: h, minutes: m };
}

/**
 * Convert an "HH:mm" string to the number of minutes since midnight.
 */
export function timeSlotToMinutes(timeStr: string): number {
  const { hours, minutes } = parseTime(timeStr);
  return hours * 60 + minutes;
}

/**
 * Get the total minutes elapsed since midnight for a Date.
 */
export function getMinutesSinceMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/**
 * Map a JS Date to a DayName. Returns `null` for Sunday (no lectures).
 */
export function getDayFromDate(date: Date): DayName | null {
  const jsDay = date.getDay(); // 0 = Sunday
  if (jsDay === 0) return null;

  const mapping: Record<number, DayName> = {
    1: "Monday",
    2: "Tuesday",
    3: "Wednesday",
    4: "Thursday",
    5: "Friday",
    6: "Saturday",
  };
  return mapping[jsDay];
}

// ─── Lecture resolution ───────────────────────────────────────────────────────

/**
 * Resolve a ScheduleEntry into a display-ready ResolvedLecture.
 *
 * - Theory entries are mapped directly.
 * - Lab entries look up the user's specific batch.
 * - Free / break entries return null (nothing to display).
 */
export function resolveLecture(
  entry: ScheduleEntry,
  timetable: Timetable,
  batch: string,
  day: DayName
): ResolvedLecture | null {
  // Breaks and free periods aren't displayable lectures
  if (entry.type === "free" || entry.type === "lunch" || entry.type === "break") {
    return null;
  }

  const slot: TimeSlot | undefined = timetable.timeSlots.find(
    (ts) => ts.id === entry.slotId
  );
  if (!slot) return null;

  if (entry.type === "theory") {
    const theory = entry as TheoryEntry;
    const course = timetable.courses[theory.courseCode];

    return {
      courseCode: theory.courseCode,
      subject: theory.subject,
      fullName: course?.fullName ?? theory.subject,
      type: theory.subjectType,
      room: theory.room,
      faculty: theory.faculty,
      startTime: slot.start,
      endTime: slot.end,
      day,
      slotId: entry.slotId,
      isLab: false,
    };
  }

  if (entry.type === "lab") {
    const lab = entry as LabEntry;
    const batchInfo = lab.batches[batch];
    if (!batchInfo) return null;

    const course = timetable.courses[batchInfo.courseCode];

    return {
      courseCode: batchInfo.courseCode,
      subject: batchInfo.subject,
      fullName: course?.fullName ?? batchInfo.subject,
      type: "P",
      room: batchInfo.room,
      faculty: batchInfo.faculty,
      startTime: slot.start,
      endTime: slot.end,
      day,
      slotId: entry.slotId,
      isLab: true,
    };
  }

  return null;
}

// ─── Current lecture ──────────────────────────────────────────────────────────

/**
 * Find the lecture that is happening RIGHT NOW.
 *
 * Returns `null` when there is no active lecture (break, free period,
 * outside working hours, or weekend).
 */
export function getCurrentLecture(
  timetable: Timetable,
  batch: string,
  now: Date = new Date()
): ResolvedLecture | null {
  const day = getDayFromDate(now);
  if (!day) return null; // Sunday

  const schedule: DaySchedule | undefined = timetable.schedule[day];
  if (!schedule) return null;

  const currentMinutes = getMinutesSinceMidnight(now);

  for (const entry of schedule) {
    const slot = timetable.timeSlots.find((ts) => ts.id === entry.slotId);
    if (!slot) continue;

    const startMin = timeSlotToMinutes(slot.start);
    const endMin = timeSlotToMinutes(slot.end);

    if (currentMinutes >= startMin && currentMinutes < endMin) {
      return resolveLecture(entry, timetable, batch, day);
    }
  }

  return null;
}

// ─── Next lecture ─────────────────────────────────────────────────────────────

/**
 * Find the NEXT upcoming lecture.
 *
 * Looks at the remaining time slots today first. If all lectures are done,
 * searches subsequent days (wrapping from Saturday → Monday).
 *
 * Returns the resolved lecture and the number of minutes until it starts.
 */
export function getNextLecture(
  timetable: Timetable,
  batch: string,
  now: Date = new Date()
): { lecture: ResolvedLecture; minutesUntil: number } | null {
  const currentMinutes = getMinutesSinceMidnight(now);
  const today = getDayFromDate(now);

  // Helper: search a single day's schedule for the first upcoming lecture
  const searchDay = (
    day: DayName,
    afterMinutes: number
  ): { lecture: ResolvedLecture; startMin: number } | null => {
    const schedule = timetable.schedule[day];
    if (!schedule) return null;

    for (const entry of schedule) {
      const slot = timetable.timeSlots.find((ts) => ts.id === entry.slotId);
      if (!slot) continue;

      const startMin = timeSlotToMinutes(slot.start);
      if (startMin <= afterMinutes) continue; // already started or past

      const resolved = resolveLecture(entry, timetable, batch, day);
      if (resolved) return { lecture: resolved, startMin };
    }
    return null;
  };

  // 1. Try to find a lecture later today
  if (today) {
    const result = searchDay(today, currentMinutes);
    if (result) {
      return {
        lecture: result.lecture,
        minutesUntil: result.startMin - currentMinutes,
      };
    }
  }

  // 2. Search subsequent days (up to 7 to cover full wrap)
  const todayIndex = today ? ALL_DAYS.indexOf(today) : -1;

  for (let offset = 1; offset <= 6; offset++) {
    const candidateIndex = (todayIndex + offset) % ALL_DAYS.length;
    const candidateDay = ALL_DAYS[candidateIndex];

    // Search from the very start of the day (-1 means "accept anything")
    const result = searchDay(candidateDay, -1);
    if (result) {
      // Calculate minutes until: remaining today + full intermediate days + minutes into target day
      const minutesLeftToday = 24 * 60 - currentMinutes;
      const fullDaysBetween = offset - 1;
      const minutesUntil =
        minutesLeftToday + fullDaysBetween * 24 * 60 + result.startMin;

      return { lecture: result.lecture, minutesUntil };
    }
  }

  return null;
}

// ─── Today's schedule ─────────────────────────────────────────────────────────

/**
 * Return all resolved lectures for today in slot order.
 *
 * Breaks are excluded; labs are resolved to the user's batch.
 */
export function getTodaySchedule(
  timetable: Timetable,
  batch: string,
  now: Date = new Date()
): ResolvedLecture[] {
  const day = getDayFromDate(now);
  if (!day) return []; // Sunday — no lectures

  const schedule = timetable.schedule[day];
  if (!schedule) return [];

  const resolved: ResolvedLecture[] = [];

  for (const entry of schedule) {
    const lecture = resolveLecture(entry, timetable, batch, day);
    if (lecture) {
      resolved.push(lecture);
    }
  }

  return resolved;
}
