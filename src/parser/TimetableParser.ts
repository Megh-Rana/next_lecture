/**
 * TimetableParser.ts
 *
 * The core parsing engine for CHARUSAT university timetable PDFs.
 *
 * This module takes an array of positioned text items (extracted by PdfExtractor)
 * and transforms them into a structured Timetable object. The algorithm works by:
 *
 *   1. Flipping Y coordinates (PDF is bottom-up, we need top-down)
 *   2. Detecting the time-slot column boundaries from header text
 *   3. Detecting day-row boundaries from day-name labels
 *   4. Assigning each text item to a grid cell (day × slot)
 *   5. Parsing cell contents into theory entries, lab entries, breaks, etc.
 *   6. Parsing the course reference table below the schedule
 *   7. Extracting metadata from the header area
 *
 * The CHARUSAT timetable PDF layout:
 *   ┌──────────────────────────────────────────────────────────┐
 *   │  University Header / Metadata                            │
 *   ├──────┬────────┬────────┬────────┬────────┬────────┬─────┤
 *   │ Day  │ Slot 1 │ Slot 2 │ Slot 3 │ Slot 4 │ Slot 5 │ ... │
 *   ├──────┼────────┼────────┼────────┼────────┼────────┼─────┤
 *   │ Mon  │  ....  │  ....  │  ....  │  ....  │  ....  │ ... │
 *   │ Tue  │  ....  │  ....  │  ....  │  ....  │  ....  │ ... │
 *   │ ...  │  ....  │  ....  │  ....  │  ....  │  ....  │ ... │
 *   ├──────┴────────┴────────┴────────┴────────┴────────┴─────┤
 *   │  Course Reference Table                                  │
 *   └──────────────────────────────────────────────────────────┘
 */

import type {
  PdfTextItem,
  ParseResult,
  Timetable,
  TimetableMetadata,
  TimeSlot,
  Course,
  DayName,
  DaySchedule,
  ScheduleEntry,
  TheoryEntry,
  LabEntry,
  FreeEntry,
  BreakEntry,
  BatchLabInfo,
} from '../types/timetable';
import { ALL_DAYS } from '../types/timetable';

// ─── Constants ───────────────────────────────────────────────────────────────

/** Position tolerance in PDF units for grouping items on the same row/column. */
const POSITION_TOLERANCE = 5;

/** Extended tolerance for wider grouping when needed. */
const WIDE_TOLERANCE = 10;

/** The 8 standard CHARUSAT time slots with their display times. */
const STANDARD_TIME_SLOTS: Array<{ start: string; end: string; isBreak?: boolean; label?: string }> = [
  { start: '09:10', end: '10:10' },
  { start: '10:10', end: '11:10' },
  { start: '11:10', end: '12:10' },
  { start: '12:10', end: '13:10' },
  { start: '13:10', end: '14:10', isBreak: true, label: 'Lunch Break' },
  { start: '14:10', end: '14:20', isBreak: true, label: 'Short Break' },
  { start: '14:20', end: '15:20' },
  { start: '15:20', end: '16:20' },
];

/**
 * Time markers we look for in the PDF header row.
 * These are fragments that appear in the time-slot headers.
 * Order matters — they correspond to the 8 columns left to right.
 */
const TIME_MARKERS = [
  '9:10',  '10:10', '11:10', '12:10',
  '1:10',  '2:10',  '2:20',  '3:20',
];

/**
 * Extended time markers including end times for better column detection.
 */
const TIME_FRAGMENTS = [
  '9:10', '10:10', '11:10', '12:10',
  '01:10', '1:10', '02:10', '2:10',
  '02:20', '2:20', '03:20', '3:20',
  '04:20', '4:20',
];

// ─── Regex Patterns ──────────────────────────────────────────────────────────

/** Matches CHARUSAT course codes: 2-4 letters + 3-4 digits (e.g., ITUC201, CEUE203). */
const COURSE_CODE_RE = /^[A-Z]{2,4}\d{3,4}$/;

/** Matches a course code anywhere in text. */
const COURSE_CODE_ANYWHERE_RE = /[A-Z]{2,4}\d{3,4}/;

/** Matches subject type markers: (T) or (P). */
const SUBJECT_TYPE_RE = /\(([TP])\)/;

/** Matches subject name with type, e.g., "FDSA(T)" or "WDF(P)". */
const SUBJECT_WITH_TYPE_RE = /([A-Z]{2,6})\(([TP])\)/;

/** Matches room numbers: 3-4 digits, optionally followed by a letter (e.g., 628B). */
const ROOM_RE = /^\d{3,4}[A-Z]?$/;

/** Matches faculty abbreviations: 2-4 uppercase letters. */
const FACULTY_RE = /^[A-Z]{2,4}$/;

/**
 * Matches lab batch entries in the timetable.
 * Pattern: "A2 Batch - ITUE203 - WDF(P) -618-MKP"
 * Groups: [1]=batch, [2]=course, [3]=subject, [4]=room, [5]=faculty
 *
 * The separators may have varying whitespace and dash styles.
 */
const LAB_ENTRY_RE =
  /([A-D]\d+)\s*Batch\s*[-–—]\s*([A-Z]{2,4}\d{3,4})\s*[-–—]\s*([A-Z]{2,6})\(P\)\s*[-–—]\s*([\w]+)\s*[-–—]\s*([A-Z]{2,4})/g;

/**
 * Matches combined batch lab entries like "A2/B2 Batch" or "C2/D2 Batch".
 */
const COMBINED_BATCH_RE =
  /([A-D]\d+)\s*\/\s*([A-D]\d+)\s*Batch\s*[-–—]\s*([A-Z]{2,4}\d{3,4})\s*[-–—]\s*([A-Z]{2,6})\(P\)\s*[-–—]\s*([\w]+)\s*[-–—]\s*([A-Z]{2,5}(?:\/[A-Z]{2,5})*)/g;

/** Matches single batch lab entry without the combined format. */
const SINGLE_BATCH_RE =
  /([A-D]\d+)\s*Batch\s*[-–—]\s*([A-Z]{2,4}\d{3,4})\s*[-–—]\s*([A-Z]{2,6})\(P\)\s*[-–—]\s*([\w]+)\s*[-–—]\s*([A-Z]{2,5}(?:\/[A-Z]{2,5})*)/g;


// ─── Helper Functions (exported) ─────────────────────────────────────────────

/**
 * Convert a 12-hour time string to 24-hour "HH:mm" format.
 *
 * @param time  Input like "9:10 AM", "12:10 PM", "01:10 PM", "4:20 PM"
 * @returns     24-hour string like "09:10", "12:10", "13:10", "16:20"
 *
 * @example
 *   parseTimeString("9:10 AM")   // "09:10"
 *   parseTimeString("12:10 PM")  // "12:10"
 *   parseTimeString("1:10 PM")   // "13:10"
 *   parseTimeString("12:10 AM")  // "00:10"
 */
export function parseTimeString(time: string): string {
  const cleaned = time.trim().toUpperCase();

  // Try to match "H:MM AM/PM" or "HH:MM AM/PM"
  const match = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (!match) {
    // If no AM/PM, assume it's already in a usable format
    const simpleMatch = cleaned.match(/^(\d{1,2}):(\d{2})$/);
    if (simpleMatch) {
      return `${simpleMatch[1].padStart(2, '0')}:${simpleMatch[2]}`;
    }
    return time.trim(); // Return as-is if we can't parse
  }

  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  const period = match[3];

  if (period === 'AM') {
    if (hours === 12) hours = 0; // 12:xx AM → 00:xx
  } else {
    // PM
    if (hours !== 12) hours += 12; // 1-11 PM → 13-23; 12 PM stays 12
  }

  return `${hours.toString().padStart(2, '0')}:${minutes}`;
}

/**
 * Detect batch identifiers from text items.
 * Looks for patterns like "A1", "B2", "C1", "D2" in batch contexts.
 *
 * @param items  Array of PdfTextItem from the PDF
 * @returns      Sorted array of unique batch names, e.g., ["A2", "B2", "C2", "D2"]
 */
export function detectBatches(items: PdfTextItem[]): string[] {
  const batches = new Set<string>();

  // Concatenate all text for batch detection
  const fullText = items.map((it) => it.text).join(' ');

  // Look for "X# Batch" patterns
  const batchMatches = fullText.matchAll(/([A-D]\d+)\s*(?:\/\s*[A-D]\d+\s*)?Batch/gi);
  for (const m of batchMatches) {
    batches.add(m[1].toUpperCase());
  }

  // Also look for combined "A2/B2" patterns
  const combinedMatches = fullText.matchAll(/([A-D]\d+)\s*\/\s*([A-D]\d+)/gi);
  for (const m of combinedMatches) {
    batches.add(m[1].toUpperCase());
    batches.add(m[2].toUpperCase());
  }

  return Array.from(batches).sort();
}

// ─── Internal Helpers ────────────────────────────────────────────────────────

/**
 * Check if two values are approximately equal within a tolerance.
 */
function approxEqual(a: number, b: number, tolerance: number = POSITION_TOLERANCE): boolean {
  return Math.abs(a - b) <= tolerance;
}

/**
 * Group text items by approximate Y position (same row).
 * Returns groups sorted by Y (top to bottom, assuming Y is already flipped).
 */
function groupByY(items: PdfTextItem[], tolerance: number = POSITION_TOLERANCE): PdfTextItem[][] {
  if (items.length === 0) return [];

  // Sort by Y position
  const sorted = [...items].sort((a, b) => a.y - b.y);

  const groups: PdfTextItem[][] = [];
  let currentGroup: PdfTextItem[] = [sorted[0]];
  let currentY = sorted[0].y;

  for (let i = 1; i < sorted.length; i++) {
    if (approxEqual(sorted[i].y, currentY, tolerance)) {
      currentGroup.push(sorted[i]);
    } else {
      // Sort group by X (left to right)
      currentGroup.sort((a, b) => a.x - b.x);
      groups.push(currentGroup);
      currentGroup = [sorted[i]];
      currentY = sorted[i].y;
    }
  }

  // Don't forget the last group
  currentGroup.sort((a, b) => a.x - b.x);
  groups.push(currentGroup);

  return groups;
}

/**
 * Find text items containing any of the given substrings (case-insensitive).
 */
function findItemsContaining(items: PdfTextItem[], substrings: string[]): PdfTextItem[] {
  return items.filter((item) => {
    const lower = item.text.toLowerCase();
    return substrings.some((s) => lower.includes(s.toLowerCase()));
  });
}

/**
 * Concatenate text items within a region into a single string,
 * sorted by Y then X. Inserts spaces between items on the same line
 * and newlines between different lines.
 */
function concatenateRegion(items: PdfTextItem[], tolerance: number = POSITION_TOLERANCE): string {
  if (items.length === 0) return '';

  const rows = groupByY(items, tolerance);
  return rows.map((row) => row.map((it) => it.text.trim()).join(' ')).join('\n');
}

/**
 * Merge nearby text fragments into longer strings by joining items
 * that are close together horizontally on the same line.
 */
function mergeHorizontalFragments(
  items: PdfTextItem[],
  yTolerance: number = POSITION_TOLERANCE,
  xGapThreshold: number = 3
): PdfTextItem[] {
  if (items.length === 0) return [];

  const rows = groupByY(items, yTolerance);
  const merged: PdfTextItem[] = [];

  for (const row of rows) {
    if (row.length === 0) continue;
    const sortedRow = [...row].sort((a, b) => a.x - b.x);

    let current = { ...sortedRow[0] };

    for (let i = 1; i < sortedRow.length; i++) {
      const next = sortedRow[i];
      const gap = next.x - (current.x + current.width);

      if (gap <= xGapThreshold) {
        // Merge: extend text and width
        current.text += next.text;
        current.width = (next.x + next.width) - current.x;
      } else {
        // Gap too large — push current and start new
        merged.push(current);
        current = { ...next };
      }
    }
    merged.push(current);
  }

  return merged;
}


// ─── Column & Row Detection ─────────────────────────────────────────────────

interface ColumnBounds {
  index: number;
  centerX: number;
  left: number;
  right: number;
}

interface RowBounds {
  day: DayName;
  centerY: number;
  top: number;
  bottom: number;
}

/**
 * Detect the X boundaries of each time-slot column from the header row.
 *
 * Strategy:
 *   1. Find all text items containing time fragments (e.g., "9:10", "10:10")
 *   2. Cluster them by X position to find column centers
 *   3. Compute column boundaries as midpoints between adjacent centers
 */
function detectColumns(
  items: PdfTextItem[],
  pageWidth: number,
  warnings: string[]
): ColumnBounds[] {
  // Find items containing time-related text
  const timeItems = findItemsContaining(items, TIME_FRAGMENTS);

  if (timeItems.length === 0) {
    warnings.push('No time markers found in PDF. Column detection may fail.');
    return [];
  }

  // Cluster by X position to find column centers.
  // Multiple text items (start time, end time, AM/PM) share similar X positions.
  const xPositions = timeItems.map((it) => it.x);
  const clusters = clusterValues(xPositions, WIDE_TOLERANCE * 2);

  // Sort clusters by X (left to right)
  clusters.sort((a, b) => a - b);

  // We expect ~8 clusters for 8 time slots, but some may merge.
  // Filter out clusters that are too close together (likely same column).
  const uniqueCenters: number[] = [];
  for (const center of clusters) {
    if (uniqueCenters.length === 0 || center - uniqueCenters[uniqueCenters.length - 1] > WIDE_TOLERANCE * 3) {
      uniqueCenters.push(center);
    }
  }

  if (uniqueCenters.length < 3) {
    warnings.push(
      `Only ${uniqueCenters.length} time columns detected (expected ~8). ` +
      'The timetable structure may not be fully parsed.'
    );
  }

  // Build column bounds using midpoints between adjacent centers
  const columns: ColumnBounds[] = [];
  for (let i = 0; i < uniqueCenters.length; i++) {
    const left = i === 0
      ? Math.max(0, uniqueCenters[i] - 30) // Leftmost column: start a bit before center
      : (uniqueCenters[i - 1] + uniqueCenters[i]) / 2;

    const right = i === uniqueCenters.length - 1
      ? pageWidth // Rightmost column: extend to page edge
      : (uniqueCenters[i] + uniqueCenters[i + 1]) / 2;

    columns.push({
      index: i,
      centerX: uniqueCenters[i],
      left,
      right,
    });
  }

  return columns;
}

/**
 * Cluster numeric values using a simple greedy algorithm.
 * Returns the average of each cluster.
 */
function clusterValues(values: number[], tolerance: number): number[] {
  if (values.length === 0) return [];

  const sorted = [...values].sort((a, b) => a - b);
  const clusters: number[][] = [[sorted[0]]];

  for (let i = 1; i < sorted.length; i++) {
    const lastCluster = clusters[clusters.length - 1];
    const lastVal = lastCluster[lastCluster.length - 1];

    if (sorted[i] - lastVal <= tolerance) {
      lastCluster.push(sorted[i]);
    } else {
      clusters.push([sorted[i]]);
    }
  }

  // Return average of each cluster
  return clusters.map((c) => c.reduce((sum, v) => sum + v, 0) / c.length);
}

/**
 * Detect the Y boundaries of each day row.
 *
 * Strategy:
 *   1. Find text items matching day names
 *   2. Use their Y positions as row anchors
 *   3. Compute row boundaries as midpoints between adjacent day Y positions
 */
function detectRows(
  items: PdfTextItem[],
  pageHeight: number,
  warnings: string[]
): RowBounds[] {
  const dayPositions: Array<{ day: DayName; y: number }> = [];

  for (const day of ALL_DAYS) {
    const dayItems = items.filter(
      (it) => it.text.trim().toLowerCase() === day.toLowerCase()
    );

    if (dayItems.length > 0) {
      // Use the first (topmost) occurrence
      const topmost = dayItems.reduce((min, it) => (it.y < min.y ? it : min));
      dayPositions.push({ day, y: topmost.y });
    }
  }

  if (dayPositions.length === 0) {
    warnings.push('No day names found in PDF. Row detection failed.');
    return [];
  }

  // Sort by Y (top to bottom)
  dayPositions.sort((a, b) => a.y - b.y);

  // Build row bounds
  const rows: RowBounds[] = [];
  for (let i = 0; i < dayPositions.length; i++) {
    const dp = dayPositions[i];

    // The day label is typically at the top of its row.
    // Row extends from just above the day label to just above the next day label.
    const top = i === 0
      ? Math.max(0, dp.y - WIDE_TOLERANCE)
      : (dayPositions[i - 1].y + dp.y) / 2;

    const bottom = i === dayPositions.length - 1
      ? dp.y + 80 // Last row: extend generously below (typical row height ~40-60 units)
      : (dp.y + dayPositions[i + 1].y) / 2;

    rows.push({
      day: dp.day,
      centerY: dp.y,
      top,
      bottom,
    });
  }

  if (dayPositions.length < 6) {
    const found = dayPositions.map((d) => d.day).join(', ');
    warnings.push(`Only ${dayPositions.length}/6 days detected: ${found}`);
  }

  return rows;
}


// ─── Cell Parsing ────────────────────────────────────────────────────────────

/**
 * Get all text items that fall within a given rectangular region.
 */
function getItemsInRegion(
  items: PdfTextItem[],
  left: number,
  right: number,
  top: number,
  bottom: number,
  tolerance: number = POSITION_TOLERANCE
): PdfTextItem[] {
  return items.filter((it) => {
    const itemCenterX = it.x + it.width / 2;
    return (
      itemCenterX >= left - tolerance &&
      itemCenterX <= right + tolerance &&
      it.y >= top - tolerance &&
      it.y <= bottom + tolerance
    );
  });
}

/**
 * Parse a single cell's text items into a ScheduleEntry.
 *
 * Cell contents are typically arranged in 4 sub-rows:
 *   1. Course code (e.g., "CSUC201")
 *   2. Subject with type (e.g., "FDSA(T)")
 *   3. Room number (e.g., "622")
 *   4. Faculty abbreviation (e.g., "SST")
 *
 * Special cases:
 *   - "Lunch" / "Break" → BreakEntry
 *   - "Student Counselling" or "SC" → FreeEntry with label
 *   - "Laboratory" → LabEntry (parsed separately)
 *   - Empty cell → FreeEntry
 */
function parseCell(
  cellItems: PdfTextItem[],
  slotId: number,
  warnings: string[],
  dayName: string,
  slotIndex: number
): ScheduleEntry | null {
  if (cellItems.length === 0) {
    return { slotId, type: 'free' } as FreeEntry;
  }

  // Merge fragments and get full cell text
  const merged = mergeHorizontalFragments(cellItems);
  const cellText = concatenateRegion(merged).trim();
  const cellTextLower = cellText.toLowerCase();

  // ── Check for breaks ──────────────────────────────────────────────────────

  if (
    cellTextLower.includes('lunch') ||
    cellTextLower.includes('break') ||
    cellTextLower.includes('short break') ||
    cellTextLower.includes('recess')
  ) {
    let label = 'Break';
    if (cellTextLower.includes('lunch')) label = 'Lunch Break';
    else if (cellTextLower.includes('short')) label = 'Short Break';

    const breakType = cellTextLower.includes('lunch') ? 'lunch' : 'break';
    return { slotId, type: breakType, label } as BreakEntry;
  }

  // ── Check for student counselling ─────────────────────────────────────────

  if (
    cellTextLower.includes('student counselling') ||
    cellTextLower.includes('counselling') ||
    (cellText.match(/^SC$/m) && cellItems.length <= 2)
  ) {
    return { slotId, type: 'free', label: 'Student Counselling' } as FreeEntry;
  }

  // ── Check for laboratory sessions (handled separately) ────────────────────

  if (cellTextLower.includes('laboratory') || cellTextLower.includes('lab session')) {
    // This will be parsed in the lab entry phase
    return null; // Signal to caller that this is a lab region
  }

  // ── Try to parse as a theory entry ────────────────────────────────────────

  const theory = parseCellAsTheory(merged, slotId, warnings, dayName, slotIndex);
  if (theory) return theory;

  // ── If we got text but couldn't parse it, warn and mark as free ───────────

  if (cellText.length > 0) {
    // It might be part of a multi-slot lab entry or something else
    // Check if it looks like lab data
    if (COURSE_CODE_ANYWHERE_RE.test(cellText) || /Batch/i.test(cellText)) {
      return null; // Likely lab content — let lab parser handle it
    }

    warnings.push(
      `Unrecognized cell content at ${dayName} slot ${slotIndex + 1}: "${cellText.substring(0, 80)}"`
    );
  }

  return { slotId, type: 'free' } as FreeEntry;
}

/**
 * Try to parse cell items as a theory lecture entry.
 * Returns null if the content doesn't look like a theory entry.
 */
function parseCellAsTheory(
  items: PdfTextItem[],
  slotId: number,
  warnings: string[],
  dayName: string,
  slotIndex: number
): TheoryEntry | null {
  // Group items by Y to get the sub-rows
  const rows = groupByY(items, POSITION_TOLERANCE);
  const texts = rows.map((row) => row.map((it) => it.text.trim()).join(' ').trim());

  // Strategy: scan all text for the 4 components
  let courseCode: string | null = null;
  let subject: string | null = null;
  let subjectType: 'T' | 'P' = 'T';
  let room: string | null = null;
  let faculty: string | null = null;

  // Also try parsing from the raw concatenated text (handles inline format like "CSUC201/FDSA(T)/622/SST")
  const fullText = texts.join(' ');
  const slashParts = fullText.split('/').map((s) => s.trim()).filter((s) => s.length > 0);

  if (slashParts.length >= 3) {
    // Looks like "CODE/SUBJ(T)/ROOM/FACULTY" format
    for (const part of slashParts) {
      if (!courseCode && COURSE_CODE_RE.test(part)) {
        courseCode = part;
      } else if (!subject && SUBJECT_WITH_TYPE_RE.test(part)) {
        const m = part.match(SUBJECT_WITH_TYPE_RE);
        if (m) {
          subject = m[1];
          subjectType = m[2] as 'T' | 'P';
        }
      } else if (!room && ROOM_RE.test(part)) {
        room = part;
      } else if (!faculty && FACULTY_RE.test(part) && part.length <= 4) {
        faculty = part;
      }
    }
  }

  // If slash parsing didn't work, try row-by-row analysis
  if (!courseCode || !subject) {
    for (const text of texts) {
      const trimmed = text.trim();

      if (!courseCode) {
        const ccMatch = trimmed.match(COURSE_CODE_ANYWHERE_RE);
        if (ccMatch) {
          courseCode = ccMatch[0];
        }
      }

      if (!subject) {
        const stMatch = trimmed.match(SUBJECT_WITH_TYPE_RE);
        if (stMatch) {
          subject = stMatch[1];
          subjectType = stMatch[2] as 'T' | 'P';
        }
      }

      if (!room) {
        const rmMatch = trimmed.match(/\b(\d{3,4}[A-Z]?)\b/);
        if (rmMatch && !COURSE_CODE_RE.test(rmMatch[1])) {
          room = rmMatch[1];
        }
      }

      if (!faculty) {
        // Faculty is usually the last row, 2-4 uppercase letters not matching a course code
        if (FACULTY_RE.test(trimmed) && !COURSE_CODE_RE.test(trimmed) && trimmed.length <= 4) {
          faculty = trimmed;
        }
      }
    }
  }

  // We need at least a course code to consider this a theory entry
  if (!courseCode) return null;

  // Provide defaults for missing fields
  if (!subject) {
    subject = courseCode; // Fallback to course code
    warnings.push(`Missing subject name for ${courseCode} at ${dayName} slot ${slotIndex + 1}`);
  }
  if (!room) {
    room = '?';
    warnings.push(`Missing room for ${courseCode} at ${dayName} slot ${slotIndex + 1}`);
  }
  if (!faculty) {
    faculty = '?';
    warnings.push(`Missing faculty for ${courseCode} at ${dayName} slot ${slotIndex + 1}`);
  }

  return {
    slotId,
    type: 'theory',
    courseCode,
    subject,
    subjectType,
    room,
    faculty,
  };
}


// ─── Lab Entry Parsing ───────────────────────────────────────────────────────

/**
 * Parse lab entries for a given day from the text in the lab region.
 *
 * Lab entries can appear in two formats:
 *   1. Combined: "A2/B2 Batch - ITUE203 - WDF(P) -618-MKP"
 *   2. Single:   "A2 Batch - ITUE203 - WDF(P) -618-MKP"
 *
 * Lab sessions typically span 2 time slots.
 *
 * @param items       All items in the lab region for this day
 * @param slotId      The starting slot ID for the lab session
 * @param warnings    Warnings collector
 * @param dayName     Day name for error context
 * @returns           LabEntry with batch info, or null if no lab entries found
 */
function parseLabEntries(
  items: PdfTextItem[],
  slotId: number,
  warnings: string[],
  dayName: string
): LabEntry | null {
  // Merge fragments and build the full text for this lab region
  const merged = mergeHorizontalFragments(items, POSITION_TOLERANCE, 5);
  const fullText = concatenateRegion(merged).replace(/\n/g, ' ');

  const batches: Record<string, BatchLabInfo> = {};

  // First try combined batch format: "A2/B2 Batch - CODE - SUBJ(P) -ROOM-FACULTY"
  let combinedMatch: RegExpExecArray | null;
  const combinedRe = new RegExp(COMBINED_BATCH_RE.source, 'gi');
  while ((combinedMatch = combinedRe.exec(fullText)) !== null) {
    const [, batch1, batch2, code, subj, rm, fac] = combinedMatch;
    const info: BatchLabInfo = {
      courseCode: code,
      subject: subj,
      room: rm,
      faculty: fac,
    };
    batches[batch1.toUpperCase()] = info;
    batches[batch2.toUpperCase()] = info;
  }

  // Then try single batch format (only for batches not already found)
  let singleMatch: RegExpExecArray | null;
  const singleRe = new RegExp(SINGLE_BATCH_RE.source, 'gi');
  while ((singleMatch = singleRe.exec(fullText)) !== null) {
    const [, batch, code, subj, rm, fac] = singleMatch;
    const batchKey = batch.toUpperCase();
    if (!batches[batchKey]) {
      batches[batchKey] = {
        courseCode: code,
        subject: subj,
        room: rm,
        faculty: fac,
      };
    }
  }

  // If we found no batches from regex, try a more lenient line-by-line parse
  if (Object.keys(batches).length === 0) {
    const lines = fullText.split(/\s{2,}|\n/).filter((l) => l.trim().length > 0);
    for (const line of lines) {
      const trimmed = line.trim();
      // Try to match "X# Batch" pattern with more flexible separators
      const flexMatch = trimmed.match(
        /([A-D]\d+)\s*(?:\/\s*([A-D]\d+)\s*)?Batch\s*[-–—:]\s*(\S+)\s*[-–—:]\s*(\S+)\s*[-–—:]\s*(\S+)\s*[-–—:]\s*(\S+)/i
      );
      if (flexMatch) {
        const [, b1, b2, code, subjRaw, rm, fac] = flexMatch;
        const subjMatch = subjRaw.match(/([A-Z]+)\(P\)/i);
        const info: BatchLabInfo = {
          courseCode: code,
          subject: subjMatch ? subjMatch[1] : subjRaw.replace(/\(P\)/i, ''),
          room: rm,
          faculty: fac,
        };
        batches[b1.toUpperCase()] = info;
        if (b2) batches[b2.toUpperCase()] = info;
      }
    }
  }

  if (Object.keys(batches).length === 0) {
    warnings.push(`Lab region detected for ${dayName} but could not parse batch entries from: "${fullText.substring(0, 120)}"`);
    return null;
  }

  return {
    slotId,
    type: 'lab',
    batches,
  };
}


// ─── Course Reference Table Parsing ──────────────────────────────────────────

/**
 * Parse the course reference table that appears below the schedule grid.
 *
 * The table typically has columns:
 *   Course Code | Short Name | Full Name | Credits | Faculty Abbr | Faculty Full Name
 *
 * We detect it by looking for known course codes below the schedule grid.
 */
function parseCourseTable(
  items: PdfTextItem[],
  scheduleBottomY: number,
  warnings: string[]
): Record<string, Course> {
  const courses: Record<string, Course> = {};

  // Get all items below the schedule grid
  const belowSchedule = items.filter((it) => it.y > scheduleBottomY - POSITION_TOLERANCE);

  if (belowSchedule.length === 0) {
    warnings.push('No text found below schedule grid — course reference table not parsed.');
    return courses;
  }

  // Merge horizontal fragments for better text extraction
  const merged = mergeHorizontalFragments(belowSchedule, POSITION_TOLERANCE, 5);

  // Group by Y to get rows of the reference table
  const rows = groupByY(merged, POSITION_TOLERANCE);

  for (const row of rows) {
    // Sort items by X within the row
    const sortedRow = [...row].sort((a, b) => a.x - b.x);
    const rowTexts = sortedRow.map((it) => it.text.trim());

    // Look for a row that starts with a course code
    let courseCodeItem: PdfTextItem | null = null;
    let courseCodeIndex = -1;

    for (let i = 0; i < sortedRow.length; i++) {
      if (COURSE_CODE_RE.test(rowTexts[i])) {
        courseCodeItem = sortedRow[i];
        courseCodeIndex = i;
        break;
      }
    }

    if (!courseCodeItem || courseCodeIndex < 0) continue;

    const code = rowTexts[courseCodeIndex];

    // Extract other fields from the remaining items in the row
    const remaining = rowTexts.slice(courseCodeIndex + 1);
    const fullRowText = remaining.join(' ');

    // Try to extract structured fields
    let shortName = '';
    let fullName = '';
    let credits = '';
    let facultyAbbrs: string[] = [];
    let facultyNames: string[] = [];

    // The short name is usually the first item after the code
    if (remaining.length > 0) {
      shortName = remaining[0];
    }

    // Full name is typically longer text
    if (remaining.length > 1) {
      // Find the full name: longest text segment or text that's not a code/abbreviation
      const candidates = remaining.slice(1).filter(
        (t) => t.length > 5 && !COURSE_CODE_RE.test(t) && !FACULTY_RE.test(t)
      );
      if (candidates.length > 0) {
        fullName = candidates[0];
      }
    }

    // Credits pattern: digits+digits or "X+Y (T+P)" 
    const creditsMatch = fullRowText.match(/(\d+\s*\+\s*\d+\s*(?:\([TP]\s*\+\s*[TP]\))?)/i);
    if (creditsMatch) {
      credits = creditsMatch[1].trim();
    }

    // Faculty abbreviations: 2-4 uppercase letters, possibly comma-separated
    const facAbbrMatches = fullRowText.match(/\b([A-Z]{2,4})\b/g);
    if (facAbbrMatches) {
      facultyAbbrs = facAbbrMatches.filter(
        (f) => !COURSE_CODE_RE.test(f) && f !== code && f.length <= 4
      );
    }

    courses[code] = {
      code,
      shortName: shortName || code,
      fullName: fullName || shortName || code,
      credits,
      facultyAbbreviations: facultyAbbrs.length > 0 ? facultyAbbrs : undefined,
      facultyNames: facultyNames.length > 0 ? facultyNames : undefined,
    };
  }

  return courses;
}


// ─── Metadata Extraction ─────────────────────────────────────────────────────

/**
 * Extract timetable metadata from the header area of the PDF.
 *
 * Looks for:
 *   - University name (e.g., "Charotar University of Science and Technology")
 *   - Department
 *   - Semester
 *   - Division
 *   - Academic year (e.g., "2024-25")
 *   - Effective date
 */
function extractMetadata(
  items: PdfTextItem[],
  scheduleTopY: number,
  warnings: string[]
): TimetableMetadata {
  // Header items are above the schedule grid
  const headerItems = items.filter((it) => it.y < scheduleTopY + POSITION_TOLERANCE);
  const merged = mergeHorizontalFragments(headerItems);
  const headerText = concatenateRegion(merged);

  const metadata: TimetableMetadata = {};

  // University name
  if (/charusat|charotar/i.test(headerText)) {
    metadata.university = 'Charotar University of Science and Technology (CHARUSAT)';
  }

  // Department
  const deptMatch = headerText.match(
    /(?:department|dept\.?)\s*(?:of\s+)?(.+?)(?:\n|$)/i
  );
  if (deptMatch) {
    metadata.department = deptMatch[1].trim();
  }

  // Program
  const programMatch = headerText.match(
    /(?:B\.?\s*Tech|M\.?\s*Tech|BCA|MCA|B\.?\s*E\.?|M\.?\s*E\.?)\s*(?:in\s+)?(.+?)(?:\n|,|$)/i
  );
  if (programMatch) {
    metadata.program = programMatch[0].trim();
  }

  // Semester
  const semMatch = headerText.match(
    /(?:sem(?:ester)?)\s*[-:]?\s*(\w+|\d+)/i
  );
  if (semMatch) {
    metadata.semester = semMatch[1].trim();
  }

  // Division
  const divMatch = headerText.match(
    /(?:div(?:ision)?|class)\s*[-:]?\s*(\w+)/i
  );
  if (divMatch) {
    metadata.division = divMatch[1].trim();
  }

  // Also look for division patterns like "3CE2", "3IT1"
  const classMatch = headerText.match(/\b(\d[A-Z]{2}\d)\b/);
  if (classMatch && !metadata.division) {
    metadata.division = classMatch[1];
  }

  // Academic year
  const yearMatch = headerText.match(/(\d{4})\s*[-–]\s*(\d{2,4})/);
  if (yearMatch) {
    metadata.academicYear = `${yearMatch[1]}-${yearMatch[2]}`;
  }

  // Effective from
  const effectiveMatch = headerText.match(
    /(?:effective|w\.?\s*e\.?\s*f\.?|from)\s*[-:]?\s*(\d{1,2}[\s/.-]\d{1,2}[\s/.-]\d{2,4})/i
  );
  if (effectiveMatch) {
    metadata.effectiveFrom = effectiveMatch[1].trim();
  }

  return metadata;
}


// ─── Main Parser ─────────────────────────────────────────────────────────────

/**
 * Parse a CHARUSAT timetable PDF into a structured Timetable object.
 *
 * This is the main entry point for the parser. It takes the raw text items
 * extracted by PdfExtractor and returns a fully structured timetable.
 *
 * @param items       Array of PdfTextItem from the PDF
 * @param pageWidth   Width of the PDF page in points
 * @param pageHeight  Height of the PDF page in points
 * @returns           ParseResult with the timetable (if successful) and any warnings/errors
 */
export function parseTimetable(
  items: PdfTextItem[],
  pageWidth: number,
  pageHeight: number
): ParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!items || items.length === 0) {
    return {
      success: false,
      errors: ['No text items found in PDF. The file may be empty or image-based.'],
      warnings,
    };
  }

  // ── Step 1: Normalize coordinates ───────────────────────────────────────

  // PDF y-axis is bottom-up. Flip so y=0 is at the top.
  const flippedItems: PdfTextItem[] = items.map((item) => ({
    ...item,
    y: pageHeight - item.y,
  }));

  // ── Step 2: Detect columns (time slots) ─────────────────────────────────

  const columns = detectColumns(flippedItems, pageWidth, warnings);

  if (columns.length === 0) {
    errors.push('Failed to detect any time-slot columns. Cannot parse timetable.');
    return { success: false, errors, warnings };
  }

  // ── Step 3: Detect rows (days) ──────────────────────────────────────────

  const rows = detectRows(flippedItems, pageHeight, warnings);

  if (rows.length === 0) {
    errors.push('Failed to detect any day rows. Cannot parse timetable.');
    return { success: false, errors, warnings };
  }

  // ── Step 4: Build time slots ────────────────────────────────────────────

  const timeSlots: TimeSlot[] = [];
  for (let i = 0; i < columns.length && i < STANDARD_TIME_SLOTS.length; i++) {
    const std = STANDARD_TIME_SLOTS[i];
    timeSlots.push({
      id: i,
      start: std.start,
      end: std.end,
      isBreak: std.isBreak,
      label: std.label,
    });
  }

  // If we detected more columns than standard slots, add extras
  if (columns.length > STANDARD_TIME_SLOTS.length) {
    for (let i = STANDARD_TIME_SLOTS.length; i < columns.length; i++) {
      timeSlots.push({
        id: i,
        start: `${16 + (i - STANDARD_TIME_SLOTS.length)}:20`,
        end: `${17 + (i - STANDARD_TIME_SLOTS.length)}:20`,
      });
      warnings.push(`Detected extra time slot column ${i + 1} — using placeholder time.`);
    }
  }

  // ── Step 5: Parse each cell ─────────────────────────────────────────────

  const schedule: Record<DayName, DaySchedule> = {} as any;
  // Track which cells returned null (potential lab regions)
  const labRegionCells: Array<{ day: DayName; colStart: number; colEnd: number; items: PdfTextItem[] }> = [];

  for (const row of rows) {
    const daySchedule: DaySchedule = [];

    for (let colIdx = 0; colIdx < columns.length; colIdx++) {
      const col = columns[colIdx];
      const slotId = colIdx;

      // Get items in this cell
      const cellItems = getItemsInRegion(
        flippedItems,
        col.left,
        col.right,
        row.top,
        row.bottom
      );

      const entry = parseCell(cellItems, slotId, warnings, row.day, colIdx);

      if (entry === null) {
        // This cell is part of a lab region — collect for lab parsing
        labRegionCells.push({
          day: row.day,
          colStart: colIdx,
          colEnd: colIdx,
          items: cellItems,
        });
        // Put a placeholder for now
        daySchedule.push({ slotId, type: 'free' } as FreeEntry);
      } else {
        daySchedule.push(entry);
      }
    }

    schedule[row.day] = daySchedule;
  }

  // ── Step 6: Parse lab entries ───────────────────────────────────────────

  // Group adjacent lab cells for the same day (labs typically span 2 slots)
  const labGroups = groupAdjacentLabCells(labRegionCells);

  for (const group of labGroups) {
    // Collect all items from the lab cells
    const allLabItems = group.cells.flatMap((c) => c.items);

    // Also try grabbing items from a wider region (labs can overlap columns)
    const firstCol = columns[group.colStart];
    const lastCol = columns[group.colEnd];
    const row = rows.find((r) => r.day === group.day);

    if (row && firstCol && lastCol) {
      const wideLabItems = getItemsInRegion(
        flippedItems,
        firstCol.left,
        lastCol.right,
        row.top,
        row.bottom,
        WIDE_TOLERANCE
      );

      // Use the wider set if it has more items
      const itemsToUse = wideLabItems.length > allLabItems.length ? wideLabItems : allLabItems;

      const labEntry = parseLabEntries(itemsToUse, group.colStart, warnings, group.day);

      if (labEntry) {
        // Replace the placeholder entries for these slots
        const daySchedule = schedule[group.day];
        if (daySchedule) {
          // Set the first slot to the lab entry
          if (group.colStart < daySchedule.length) {
            daySchedule[group.colStart] = labEntry;
          }

          // Set subsequent slots to the same lab entry (labs span multiple slots)
          for (let i = group.colStart + 1; i <= group.colEnd && i < daySchedule.length; i++) {
            daySchedule[i] = {
              slotId: i,
              type: 'lab',
              batches: labEntry.batches,
            } as LabEntry;
          }
        }
      }
    }
  }

  // ── Step 7: Parse course reference table ────────────────────────────────

  const scheduleBottomY = Math.max(...rows.map((r) => r.bottom));
  const courses = parseCourseTable(flippedItems, scheduleBottomY, warnings);

  // Also collect course info from the schedule entries themselves
  for (const day of ALL_DAYS) {
    const daySchedule = schedule[day];
    if (!daySchedule) continue;

    for (const entry of daySchedule) {
      if (entry.type === 'theory') {
        if (!courses[entry.courseCode]) {
          courses[entry.courseCode] = {
            code: entry.courseCode,
            shortName: entry.subject,
            fullName: entry.subject, // Will be enriched by reference table if available
            credits: '',
          };
        }
      } else if (entry.type === 'lab') {
        for (const [, batchInfo] of Object.entries(entry.batches)) {
          if (!courses[batchInfo.courseCode]) {
            courses[batchInfo.courseCode] = {
              code: batchInfo.courseCode,
              shortName: batchInfo.subject,
              fullName: batchInfo.subject,
              credits: '',
            };
          }
        }
      }
    }
  }

  // ── Step 8: Detect batches ──────────────────────────────────────────────

  const batches = detectBatches(items); // Use original (un-flipped) items for text search

  // ── Step 9: Extract metadata ────────────────────────────────────────────

  const scheduleTopY = Math.min(...rows.map((r) => r.top));
  const metadata = extractMetadata(flippedItems, scheduleTopY, warnings);

  // ── Step 10: Fill in missing days ───────────────────────────────────────

  for (const day of ALL_DAYS) {
    if (!schedule[day]) {
      schedule[day] = timeSlots.map((slot) => ({
        slotId: slot.id,
        type: 'free' as const,
      }));
      warnings.push(`No data found for ${day} — filled with free slots.`);
    }
  }

  // ── Build and return the timetable ──────────────────────────────────────

  const timetable: Timetable = {
    metadata,
    timeSlots,
    courses,
    schedule,
    batches,
  };

  return {
    success: true,
    timetable,
    errors,
    warnings,
  };
}


// ─── Lab Cell Grouping ───────────────────────────────────────────────────────

interface LabCellGroup {
  day: DayName;
  colStart: number;
  colEnd: number;
  cells: Array<{ colStart: number; colEnd: number; items: PdfTextItem[] }>;
}

/**
 * Group adjacent lab region cells for the same day.
 * Labs typically span 2 consecutive time slots.
 */
function groupAdjacentLabCells(
  cells: Array<{ day: DayName; colStart: number; colEnd: number; items: PdfTextItem[] }>
): LabCellGroup[] {
  if (cells.length === 0) return [];

  // Sort by day then column
  const sorted = [...cells].sort((a, b) => {
    const dayDiff = ALL_DAYS.indexOf(a.day) - ALL_DAYS.indexOf(b.day);
    if (dayDiff !== 0) return dayDiff;
    return a.colStart - b.colStart;
  });

  const groups: LabCellGroup[] = [];
  let current: LabCellGroup = {
    day: sorted[0].day,
    colStart: sorted[0].colStart,
    colEnd: sorted[0].colEnd,
    cells: [sorted[0]],
  };

  for (let i = 1; i < sorted.length; i++) {
    const cell = sorted[i];

    // Merge if same day and adjacent column
    if (cell.day === current.day && cell.colStart <= current.colEnd + 1) {
      current.colEnd = Math.max(current.colEnd, cell.colEnd);
      current.cells.push(cell);
    } else {
      groups.push(current);
      current = {
        day: cell.day,
        colStart: cell.colStart,
        colEnd: cell.colEnd,
        cells: [cell],
      };
    }
  }
  groups.push(current);

  return groups;
}


// ─── Default Export ──────────────────────────────────────────────────────────

export default parseTimetable;
