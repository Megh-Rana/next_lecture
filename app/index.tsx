import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  RefreshControl,
  Animated,
  AppState,
  AppStateStatus,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Colors, Typography, Spacing, BorderRadius } from "../src/constants/theme";
import LectureCard from "../src/components/LectureCard";
import TimelineItem from "../src/components/TimelineItem";
import BatchSelector from "../src/components/BatchSelector";
import { loadTimetable, loadSettings, saveSettings } from "../src/services/StorageService";
import {
  getCurrentLecture,
  getNextLecture,
  getTodaySchedule,
  getDayFromDate,
} from "../src/services/ScheduleService";
import { scheduleLectureNotifications } from "../src/services/NotificationService";
import { formatTime12h } from "../src/utils/timeUtils";
import { getTimeProgress } from "../src/utils/timeUtils";
import type { Timetable, ResolvedLecture, AppSettings } from "../src/types/timetable";
import { useRouter } from "expo-router";

export default function HomeScreen() {
  const [timetable, setTimetable] = useState<Timetable | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [currentLecture, setCurrentLecture] = useState<ResolvedLecture | null>(null);
  const [nextLectureInfo, setNextLectureInfo] = useState<{
    lecture: ResolvedLecture;
    minutesUntil: number;
  } | null>(null);
  const [todaySchedule, setTodaySchedule] = useState<ResolvedLecture[]>([]);
  const [timeProgress, setTimeProgress] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const router = useRouter();

  // Load data from storage
  const loadData = useCallback(() => {
    const tt = loadTimetable();
    const s = loadSettings();
    setTimetable(tt);
    setSettings(s);
  }, []);

  // Compute schedule state
  const computeState = useCallback(() => {
    if (!timetable || !settings?.selectedBatch) return;

    const now = new Date();
    const batch = settings.selectedBatch;

    const current = getCurrentLecture(timetable, batch, now);
    const next = getNextLecture(timetable, batch, now);
    const today = getTodaySchedule(timetable, batch, now);

    setCurrentLecture(current);
    setNextLectureInfo(next);
    setTodaySchedule(today);

    // Compute progress for current lecture
    if (current) {
      const progress = getTimeProgress(current.startTime, current.endTime, now);
      setTimeProgress(progress);
    } else {
      setTimeProgress(0);
    }

    // Update widget (Android only — dynamic import avoids loading the native
    // module on non-Android platforms where it isn't available)
    if (Platform.OS === "android") {
      Promise.all([
        import("react-native-android-widget"),
        import("../src/widgets/widgetTaskHandler"),
      ])
        .then(([{ requestWidgetUpdate }, { WidgetContent }]) => {
          requestWidgetUpdate({
            widgetName: "NextLectureWidget",
            renderWidget: () => <WidgetContent />,
          }).catch(() => {});
        })
        .catch(() => {});
    }
  }, [timetable, settings]);

  // Initial load
  useEffect(() => {
    loadData();
  }, [loadData]);

  // Recompute when data changes
  useEffect(() => {
    computeState();
  }, [computeState]);

  // Auto-refresh every minute
  useEffect(() => {
    const interval = setInterval(computeState, 60000);
    return () => clearInterval(interval);
  }, [computeState]);

  // Refresh on app foreground
  useEffect(() => {
    const subscription = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (nextState === "active") {
          loadData();
          computeState();
        }
      }
    );
    return () => subscription.remove();
  }, [loadData, computeState]);

  // Entrance animation
  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  // Pull to refresh
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
    computeState();
    setTimeout(() => setRefreshing(false), 500);
  }, [loadData, computeState]);

  // Handle batch change
  const handleBatchSelect = (batch: string) => {
    if (settings) {
      const newSettings = { ...settings, selectedBatch: batch };
      saveSettings(newSettings);
      setSettings(newSettings);

      // Reschedule reminders for the new batch
      if (timetable && newSettings.notificationsEnabled) {
        scheduleLectureNotifications(
          timetable,
          batch,
          newSettings.notificationMinutesBefore
        ).catch((err) => console.error("Error rescheduling notifications", err));
      }
    }
  };

  const dayName = getDayFromDate(new Date());
  const now = new Date();
  const currentTimeStr = formatTime12h(
    `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`
  );

  // No timetable imported yet
  if (!timetable) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <LinearGradient
          colors={[Colors.background, "#0F1729", Colors.background]}
          style={styles.gradientBg}
        >
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyEmoji}>📚</Text>
            <Text style={styles.emptyTitle}>No Timetable Yet</Text>
            <Text style={styles.emptySubtitle}>
              Import your timetable PDF to get started
            </Text>
            <View style={styles.importButton}>
              <Text
                style={styles.importButtonText}
                onPress={() => router.push("/import")}
              >
                Import Timetable →
              </Text>
            </View>
          </View>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  // No batch selected
  if (!settings?.selectedBatch) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <LinearGradient
          colors={[Colors.background, "#0F1729", Colors.background]}
          style={styles.gradientBg}
        >
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyEmoji}>🎯</Text>
            <Text style={styles.emptyTitle}>Select Your Batch</Text>
            <Text style={styles.emptySubtitle}>
              Choose your batch to see your personalized schedule
            </Text>
            <View style={styles.batchPickerWrap}>
              <BatchSelector
                batches={timetable.batches}
                selected={null}
                onSelect={handleBatchSelect}
              />
            </View>
          </View>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  const heroStatus = currentLecture
    ? "current"
    : nextLectureInfo
    ? "upcoming"
    : "none";
  const heroLecture = currentLecture || nextLectureInfo?.lecture || null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient
        colors={[Colors.background, "#0F1729", Colors.background]}
        style={styles.gradientBg}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
              progressBackgroundColor={Colors.surface}
            />
          }
        >
          <Animated.View style={{ opacity: fadeAnim }}>
            {/* Header */}
            <View style={styles.header}>
              <View>
                <Text style={styles.greeting}>
                  {dayName || "Sunday"} • {currentTimeStr}
                </Text>
                <Text style={styles.headerTitle}>
                  {timetable.metadata.division
                    ? `Division ${timetable.metadata.division}`
                    : "Your Schedule"}
                </Text>
              </View>
              <View style={styles.batchBadge}>
                <Text style={styles.batchBadgeText}>
                  {settings.selectedBatch}
                </Text>
              </View>
            </View>

            {/* Batch Selector */}
            <View style={styles.batchSection}>
              <BatchSelector
                batches={timetable.batches}
                selected={settings.selectedBatch}
                onSelect={handleBatchSelect}
              />
            </View>

            {/* Hero Card */}
            <View style={styles.heroSection}>
              <LectureCard
                lecture={heroLecture}
                status={heroStatus}
                minutesUntil={nextLectureInfo?.minutesUntil}
                timeProgress={currentLecture ? timeProgress : undefined}
              />
            </View>

            {/* Today's Timeline */}
            <View style={styles.timelineSection}>
              <Text style={styles.sectionTitle}>
                {dayName ? `${dayName}'s Schedule` : "No Classes Today"}
              </Text>
              {todaySchedule.length > 0 ? (
                todaySchedule.map((lecture, index) => {
                  const nowMins =
                    now.getHours() * 60 + now.getMinutes();
                  const [startH, startM] = lecture.startTime
                    .split(":")
                    .map(Number);
                  const [endH, endM] = lecture.endTime
                    .split(":")
                    .map(Number);
                  const startMins = startH * 60 + startM;
                  const endMins = endH * 60 + endM;
                  const isActive =
                    nowMins >= startMins && nowMins < endMins;
                  const isPast = nowMins >= endMins;

                  return (
                    <TimelineItem
                      key={`${lecture.slotId}-${index}`}
                      lecture={lecture}
                      isActive={isActive}
                      isPast={isPast}
                    />
                  );
                })
              ) : (
                <View style={styles.noClassesCard}>
                  <Text style={styles.noClassesText}>
                    {dayName === null
                      ? "🎉 It's Sunday! Enjoy your day off."
                      : "No more classes scheduled for today."}
                  </Text>
                </View>
              )}
            </View>

            {/* Semester Info */}
            {timetable.metadata.semester && (
              <View style={styles.metaCard}>
                <Text style={styles.metaText}>
                  {timetable.metadata.semester} •{" "}
                  {timetable.metadata.academicYear || ""}
                </Text>
                {timetable.metadata.effectiveFrom && (
                  <Text style={styles.metaSubtext}>
                    Effective from {timetable.metadata.effectiveFrom}
                  </Text>
                )}
              </View>
            )}
          </Animated.View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  gradientBg: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.huge,
    paddingBottom: 100,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  greeting: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4,
  },
  headerTitle: {
    ...Typography.h1,
    color: Colors.textPrimary,
  },
  batchBadge: {
    backgroundColor: Colors.primary + "22",
    borderColor: Colors.primary + "44",
    borderWidth: 1,
    borderRadius: BorderRadius.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  batchBadgeText: {
    ...Typography.bodyBold,
    color: Colors.primaryLight,
  },
  batchSection: {
    marginBottom: Spacing.xl,
  },
  heroSection: {
    marginBottom: Spacing.xxl,
  },
  timelineSection: {
    marginBottom: Spacing.xxl,
  },
  sectionTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  noClassesCard: {
    backgroundColor: Colors.surfaceGlass,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    alignItems: "center",
  },
  noClassesText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
  },
  metaCard: {
    backgroundColor: Colors.surfaceGlass,
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    alignItems: "center",
  },
  metaText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  metaSubtext: {
    ...Typography.tiny,
    color: Colors.textMuted,
    marginTop: 2,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.xxxl,
  },
  emptyEmoji: {
    fontSize: 64,
    marginBottom: Spacing.xl,
  },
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
    marginBottom: Spacing.xxl,
  },
  importButton: {
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.pill,
    paddingHorizontal: Spacing.xxl,
    paddingVertical: Spacing.md,
  },
  importButtonText: {
    ...Typography.bodyBold,
    color: Colors.textPrimary,
  },
  batchPickerWrap: {
    width: "100%",
    paddingHorizontal: Spacing.xl,
  },
});
