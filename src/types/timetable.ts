/**
 * Core data types for the NextLecture timetable app.
 * These types model CHARUSAT-format timetables parsed from PDF.
 */

// ─── Time ────────────────────────────────────────────────────────────────────

export interface TimeSlot {
  id: number;
  start: string; // "HH:mm" in 24h format
  end: string;
  isBreak?: boolean;
  label?: string; // "Short Break", "Lunch Break"
}

export type DayName =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday";

export const ALL_DAYS: DayName[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

// ─── Course ──────────────────────────────────────────────────────────────────

export interface Course {
  code: string; // "ITUC201"
  shortName: string; // "FCN"
  fullName: string; // "Fundamentals of Computer Networks"
  credits: string; // "4+1 (T+P)"
  facultyAbbreviations?: string[]; // ["RPP", "UMC", "MCD", "PSP"]
  facultyNames?: string[]; // ["Ritesh P Patel", ...]
}

// ─── Lecture Entries ─────────────────────────────────────────────────────────

export type LectureType = "theory" | "lab" | "free" | "lunch" | "break";

export interface TheoryEntry {
  slotId: number;
  type: "theory";
  courseCode: string;
  subject: string; // short name like "FDSA"
  subjectType: "T" | "P"; // Theory or Practical
  room: string;
  faculty: string; // abbreviation
}

export interface LabEntry {
  slotId: number;
  type: "lab";
  batches: Record<string, BatchLabInfo>;
}

export interface BatchLabInfo {
  courseCode: string;
  subject: string;
  room: string;
  faculty: string;
}

export interface FreeEntry {
  slotId: number;
  type: "free";
}

export interface BreakEntry {
  slotId: number;
  type: "lunch" | "break";
  label: string;
}

export interface StudentCounsellingEntry {
  slotId: number;
  type: "free";
  label?: string;
}

export type ScheduleEntry = TheoryEntry | LabEntry | FreeEntry | BreakEntry;

// ─── Day Schedule ────────────────────────────────────────────────────────────

export type DaySchedule = ScheduleEntry[];

// ─── Full Timetable ──────────────────────────────────────────────────────────

export interface TimetableMetadata {
  university?: string;
  department?: string;
  program?: string;
  semester?: string;
  division?: string;
  academicYear?: string;
  effectiveFrom?: string;
}

export interface Timetable {
  metadata: TimetableMetadata;
  timeSlots: TimeSlot[];
  courses: Record<string, Course>;
  schedule: Record<DayName, DaySchedule>;
  batches: string[];
}

// ─── Resolved Lecture (for display) ──────────────────────────────────────────

export interface ResolvedLecture {
  courseCode: string;
  subject: string;
  fullName: string;
  type: "T" | "P";
  room: string;
  faculty: string;
  startTime: string; // "HH:mm"
  endTime: string;
  day: DayName;
  slotId: number;
  isLab: boolean;
}

// ─── PDF Parser Types ────────────────────────────────────────────────────────

export interface PdfTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName?: string;
}

export interface ParseResult {
  success: boolean;
  timetable?: Timetable;
  errors: string[];
  warnings: string[];
}

// ─── App State ───────────────────────────────────────────────────────────────

export interface AppSettings {
  selectedBatch: string | null;
  darkMode: boolean;
  notificationsEnabled: boolean;
  notificationMinutesBefore: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  selectedBatch: null,
  darkMode: true,
  notificationsEnabled: true,
  notificationMinutesBefore: 5,
};
