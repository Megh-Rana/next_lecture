/**
 * Widget task handler — bridges the widget lifecycle with app data.
 *
 * This runs in a separate process from the main app. It reads
 * timetable data from MMKV (SharedPreferences) and renders
 * the NextLectureWidget with current schedule info.
 */
import React from "react";
import type { WidgetTaskHandlerProps, ColorProp } from "react-native-android-widget";
import { NextLectureWidget } from "./NextLectureWidget";
import { loadTimetable, loadSettings } from "../services/StorageService";
import {
  getCurrentLecture,
  getNextLecture,
  getDayFromDate,
} from "../services/ScheduleService";
import { formatTimeRange, formatMinutesRemaining } from "../utils/timeUtils";
import { getSubjectColor } from "../constants/theme";

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const widgetInfo = props.widgetInfo;

  switch (props.widgetAction) {
    case "WIDGET_ADDED":
    case "WIDGET_UPDATE":
    case "WIDGET_RESIZED":
      props.renderWidget(<WidgetContent />);
      break;

    case "WIDGET_CLICK":
      // The click action is set to "OPEN_APP" in the widget component,
      // so this will open the app. Nothing extra to do here.
      break;

    case "WIDGET_DELETED":
      // Cleanup if needed
      break;

    default:
      break;
  }
}

export function WidgetContent() {
  let timetable = null;
  let settings = null;

  try {
    timetable = loadTimetable();
    settings = loadSettings();
  } catch (e) {
    // MMKV not ready yet (e.g. widget process starting up before the app has
    // run once). Render a safe fallback instead of crashing.
    console.warn("[WidgetContent] Storage not ready:", e);
    return <NextLectureWidget status="no_timetable" />;
  }

  // No timetable imported
  if (!timetable) {
    return <NextLectureWidget status="no_timetable" />;
  }

  // No batch selected
  if (!settings.selectedBatch) {
    return <NextLectureWidget status="no_batch" />;
  }

  const now = new Date();
  const batch = settings.selectedBatch;
  const dayName = getDayFromDate(now);

  // Check current lecture
  const current = getCurrentLecture(timetable, batch, now);
  if (current) {
    const timeLabel = formatTimeRange(current.startTime, current.endTime);
    return (
      <NextLectureWidget
        status="current"
        subjectShort={current.subject}
        subjectFull={current.fullName}
        room={`Room ${current.room}`}
        faculty={current.faculty}
        timeLabel={timeLabel}
        statusLabel="HAPPENING NOW"
        accentColor={getSubjectColor(current.subject) as ColorProp}
        day={dayName || ""}
      />
    );
  }

  // Check next lecture
  const nextInfo = getNextLecture(timetable, batch, now);
  if (nextInfo) {
    const { lecture, minutesUntil } = nextInfo;
    const timeLabel = formatTimeRange(lecture.startTime, lecture.endTime);
    const isToday = lecture.day === dayName;
    const statusLabel = isToday
      ? `STARTS IN ${formatMinutesRemaining(minutesUntil).toUpperCase()}`
      : `NEXT: ${lecture.day.toUpperCase()}`;

    return (
      <NextLectureWidget
        status="upcoming"
        subjectShort={lecture.subject}
        subjectFull={lecture.fullName}
        room={`Room ${lecture.room}`}
        faculty={lecture.faculty}
        timeLabel={timeLabel}
        statusLabel={statusLabel}
        accentColor={getSubjectColor(lecture.subject) as ColorProp}
        day={isToday ? "" : lecture.day}
      />
    );
  }

  // No more lectures
  return <NextLectureWidget status="none" />;
}
