/**
 * NotificationService — Handles lecture reminders using expo-notifications.
 *
 * Schedules weekly recurring silent notifications before each class.
 */

import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { Timetable, DayName, ResolvedLecture } from "../types/timetable";
import { getDayFromDate, resolveLecture } from "./ScheduleService";

// Day to weekly trigger weekday mapping (Sunday = 1, Monday = 2, ..., Saturday = 7)
const DAY_TO_WEEKDAY: Record<DayName, number> = {
  Monday: 2,
  Tuesday: 3,
  Wednesday: 4,
  Thursday: 5,
  Friday: 6,
  Saturday: 7,
};

// Configure local notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false, // Silent notifications
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Request notification permissions from the user.
 * Returns true if permissions were granted, false otherwise.
 */
export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("lecture-reminders", {
      name: "Lecture Reminders",
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: null,
      sound: null, // Silent channel
    });
  }

  return finalStatus === "granted";
}

/**
 * Cancel all scheduled notifications and re-schedule them based on the timetable and batch.
 */
export async function scheduleLectureNotifications(
  timetable: Timetable,
  batch: string,
  minutesBefore: number
): Promise<void> {
  if (Platform.OS === "web") return;

  // First, clear all existing notifications
  await Notifications.cancelAllScheduledNotificationsAsync();

  const permission = await requestNotificationPermissions();
  if (!permission) {
    console.warn("[NotificationService] No notification permission granted.");
    return;
  }

  // Iterate over all working days
  const days: DayName[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  for (const day of days) {
    const schedule = timetable.schedule[day] || [];
    const weekdayNum = DAY_TO_WEEKDAY[day];

    for (const entry of schedule) {
      const lecture = resolveLecture(entry, timetable, batch, day);
      if (!lecture) continue; // Skip breaks and free periods

      // Parse start time (HH:mm)
      const [hStr, mStr] = lecture.startTime.split(":");
      const hours = parseInt(hStr, 10);
      const minutes = parseInt(mStr, 10);

      // Compute trigger time (subtracting minutesBefore)
      let targetMinutes = hours * 60 + minutes - minutesBefore;
      if (targetMinutes < 0) {
        // If it goes before midnight, skip or schedule at midnight
        targetMinutes = 0;
      }

      const targetHour = Math.floor(targetMinutes / 60);
      const targetMinute = targetMinutes % 60;

      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `Next Lecture: ${lecture.subject}`,
            body: `Room ${lecture.room} | Faculty: ${lecture.faculty}\nStarts at ${lecture.startTime}`,
            data: { lecture },
            sound: false, // Prevent sound
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: weekdayNum,
            hour: targetHour,
            minute: targetMinute,
          } as any, // Cast due to type definition discrepancies across versions
        });
      } catch (err) {
        console.error(
          `[NotificationService] Failed to schedule notification for ${lecture.subject} on ${day}`,
          err
        );
      }
    }
  }

  console.log("[NotificationService] Successfully scheduled all weekly reminders.");
}

/**
 * Cancel all scheduled reminders.
 */
export async function cancelAllNotifications(): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
