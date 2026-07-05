import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  Dimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  Colors,
  Typography,
  Spacing,
  BorderRadius,
  getSubjectColor,
  withOpacity,
} from "../src/constants/theme";
import { loadTimetable, loadSettings } from "../src/services/StorageService";
import { resolveLecture } from "../src/services/ScheduleService";
import { formatTime12h } from "../src/utils/timeUtils";
import type {
  Timetable,
  DayName,
  ALL_DAYS,
  ScheduleEntry,
} from "../src/types/timetable";

const DAYS: DayName[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const DAY_SHORT: Record<DayName, string> = {
  Monday: "Mon",
  Tuesday: "Tue",
  Wednesday: "Wed",
  Thursday: "Thu",
  Friday: "Fri",
  Saturday: "Sat",
};

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function ScheduleScreen() {
  const [timetable, setTimetable] = useState<Timetable | null>(null);
  const [selectedDay, setSelectedDay] = useState<DayName>(() => {
    const dayIndex = new Date().getDay();
    // 0=Sun, 1=Mon, etc.
    if (dayIndex === 0) return "Monday";
    return DAYS[dayIndex - 1] || "Monday";
  });
  const [batch, setBatch] = useState<string | null>(null);

  useEffect(() => {
    const tt = loadTimetable();
    const s = loadSettings();
    setTimetable(tt);
    setBatch(s.selectedBatch);
  }, []);

  if (!timetable) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <LinearGradient
          colors={[Colors.background, "#0F1729", Colors.background]}
          style={styles.gradientBg}
        >
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyEmoji}>📅</Text>
            <Text style={styles.emptyTitle}>No Schedule</Text>
            <Text style={styles.emptySubtitle}>
              Import a timetable to see your weekly schedule
            </Text>
          </View>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  const daySchedule = timetable.schedule[selectedDay] || [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient
        colors={[Colors.background, "#0F1729", Colors.background]}
        style={styles.gradientBg}
      >
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Weekly Schedule</Text>
            {batch && (
              <View style={styles.batchTag}>
                <Text style={styles.batchTagText}>{batch}</Text>
              </View>
            )}
          </View>

          {/* Day Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.dayTabs}
            contentContainerStyle={styles.dayTabsContent}
          >
            {DAYS.map((day) => {
              const isSelected = day === selectedDay;
              const isToday =
                new Date().getDay() === DAYS.indexOf(day) + 1;
              return (
                <TouchableOpacity
                  key={day}
                  onPress={() => setSelectedDay(day)}
                  style={[
                    styles.dayTab,
                    isSelected && styles.dayTabSelected,
                  ]}
                >
                  {isSelected ? (
                    <LinearGradient
                      colors={Colors.gradientPrimary}
                      style={styles.dayTabGradient}
                    >
                      <Text style={styles.dayTabTextSelected}>
                        {DAY_SHORT[day]}
                      </Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.dayTabInner}>
                      <Text
                        style={[
                          styles.dayTabText,
                          isToday && styles.dayTabTextToday,
                        ]}
                      >
                        {DAY_SHORT[day]}
                      </Text>
                      {isToday && <View style={styles.todayDot} />}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Schedule Grid */}
          <ScrollView
            style={styles.scheduleScroll}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scheduleContent}
          >
            {daySchedule.map((entry: ScheduleEntry, index: number) => {
              const timeSlot = timetable.timeSlots[entry.slotId];
              if (!timeSlot) return null;

              // Break/Lunch
              if (entry.type === "lunch" || entry.type === "break") {
                return (
                  <View key={index} style={styles.breakRow}>
                    <View style={styles.timeCol}>
                      <Text style={styles.timeText}>
                        {formatTime12h(timeSlot.start)}
                      </Text>
                    </View>
                    <View style={styles.breakCard}>
                      <Text style={styles.breakText}>
                        {entry.type === "lunch"
                          ? "🍽️ Lunch Break"
                          : "☕ Short Break"}
                      </Text>
                    </View>
                  </View>
                );
              }

              // Free period
              if (entry.type === "free") {
                return (
                  <View key={index} style={styles.gridRow}>
                    <View style={styles.timeCol}>
                      <Text style={styles.timeText}>
                        {formatTime12h(timeSlot.start)}
                      </Text>
                    </View>
                    <View style={[styles.cellCard, styles.freeCell]}>
                      <Text style={styles.freeCellText}>Free Period</Text>
                    </View>
                  </View>
                );
              }

              // Theory
              if (entry.type === "theory") {
                const subjectColor = getSubjectColor(entry.subject);
                return (
                  <View key={index} style={styles.gridRow}>
                    <View style={styles.timeCol}>
                      <Text style={styles.timeText}>
                        {formatTime12h(timeSlot.start)}
                      </Text>
                      <Text style={styles.timeEndText}>
                        {formatTime12h(timeSlot.end)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.cellCard,
                        {
                          borderLeftColor: subjectColor,
                          backgroundColor: withOpacity(subjectColor, 0.08),
                        },
                      ]}
                    >
                      <View style={styles.cellHeader}>
                        <Text
                          style={[
                            styles.cellSubject,
                            { color: subjectColor },
                          ]}
                        >
                          {entry.subject}
                        </Text>
                        <View
                          style={[
                            styles.typeBadge,
                            { backgroundColor: withOpacity(subjectColor, 0.2) },
                          ]}
                        >
                          <Text
                            style={[
                              styles.typeBadgeText,
                              { color: subjectColor },
                            ]}
                          >
                            Theory
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.cellCourse}>
                        {timetable.courses[entry.courseCode]?.fullName ||
                          entry.courseCode}
                      </Text>
                      <View style={styles.cellMeta}>
                        <Text style={styles.cellRoom}>
                          📍 Room {entry.room}
                        </Text>
                        <Text style={styles.cellFaculty}>
                          👤 {entry.faculty}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              }

              // Lab
              if (entry.type === "lab" && batch && entry.batches[batch]) {
                const labInfo = entry.batches[batch];
                const subjectColor = getSubjectColor(labInfo.subject);
                return (
                  <View key={index} style={styles.gridRow}>
                    <View style={styles.timeCol}>
                      <Text style={styles.timeText}>
                        {formatTime12h(timeSlot.start)}
                      </Text>
                      <Text style={styles.timeEndText}>
                        {formatTime12h(timeSlot.end)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.cellCard,
                        {
                          borderLeftColor: subjectColor,
                          backgroundColor: withOpacity(subjectColor, 0.08),
                        },
                      ]}
                    >
                      <View style={styles.cellHeader}>
                        <Text
                          style={[
                            styles.cellSubject,
                            { color: subjectColor },
                          ]}
                        >
                          {labInfo.subject}
                        </Text>
                        <View
                          style={[
                            styles.typeBadge,
                            {
                              backgroundColor: withOpacity(
                                subjectColor,
                                0.2
                              ),
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.typeBadgeText,
                              { color: subjectColor },
                            ]}
                          >
                            LAB
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.cellCourse}>
                        {timetable.courses[labInfo.courseCode]?.fullName ||
                          labInfo.courseCode}
                      </Text>
                      <View style={styles.cellMeta}>
                        <Text style={styles.cellRoom}>
                          📍 Room {labInfo.room}
                        </Text>
                        <Text style={styles.cellFaculty}>
                          👤 {labInfo.faculty}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              }

              // Lab but no batch match
              if (entry.type === "lab") {
                return (
                  <View key={index} style={styles.gridRow}>
                    <View style={styles.timeCol}>
                      <Text style={styles.timeText}>
                        {formatTime12h(timeSlot.start)}
                      </Text>
                    </View>
                    <View style={[styles.cellCard, styles.freeCell]}>
                      <Text style={styles.freeCellText}>
                        Lab Session (other batch)
                      </Text>
                    </View>
                  </View>
                );
              }

              return null;
            })}
          </ScrollView>
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  gradientBg: { flex: 1 },
  container: { flex: 1, paddingTop: Spacing.huge },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  headerTitle: { ...Typography.h1, color: Colors.textPrimary },
  batchTag: {
    backgroundColor: Colors.primary + "22",
    borderColor: Colors.primary + "44",
    borderWidth: 1,
    borderRadius: BorderRadius.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  batchTagText: { ...Typography.caption, color: Colors.primaryLight },
  dayTabs: { maxHeight: 50, marginBottom: Spacing.lg },
  dayTabsContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  dayTab: { borderRadius: BorderRadius.md, overflow: "hidden" },
  dayTabSelected: {},
  dayTabGradient: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  dayTabInner: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    backgroundColor: Colors.surfaceGlass,
    alignItems: "center",
  },
  dayTabText: { ...Typography.bodyBold, color: Colors.textSecondary },
  dayTabTextSelected: { ...Typography.bodyBold, color: "#FFFFFF" },
  dayTabTextToday: { color: Colors.primaryLight },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.primary,
    marginTop: 2,
  },
  scheduleScroll: { flex: 1 },
  scheduleContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 100,
  },
  gridRow: {
    flexDirection: "row",
    marginBottom: Spacing.md,
    alignItems: "flex-start",
  },
  breakRow: {
    flexDirection: "row",
    marginBottom: Spacing.sm,
    alignItems: "center",
  },
  timeCol: {
    width: 56,
    marginRight: Spacing.md,
    paddingTop: Spacing.sm,
  },
  timeText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  timeEndText: {
    ...Typography.tiny,
    color: Colors.textMuted,
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  cellCard: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderLeftWidth: 3,
  },
  cellHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  cellSubject: {
    ...Typography.h3,
  },
  typeBadge: {
    borderRadius: BorderRadius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  typeBadgeText: {
    ...Typography.tiny,
    fontWeight: "700",
  },
  cellCourse: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  cellMeta: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  cellRoom: {
    ...Typography.tiny,
    color: Colors.textMuted,
  },
  cellFaculty: {
    ...Typography.tiny,
    color: Colors.textMuted,
  },
  freeCell: {
    borderLeftColor: Colors.textMuted,
    backgroundColor: Colors.free,
    borderLeftWidth: 3,
  },
  freeCellText: {
    ...Typography.caption,
    color: Colors.textMuted,
    fontStyle: "italic",
  },
  breakCard: {
    flex: 1,
    backgroundColor: Colors.break,
    borderRadius: BorderRadius.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  breakText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.xxxl,
  },
  emptyEmoji: { fontSize: 64, marginBottom: Spacing.xl },
  emptyTitle: {
    ...Typography.h1,
    color: Colors.textPrimary,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  emptySubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
  },
});
