/**
 * LectureCard — The HERO component of NextLecture.
 *
 * A premium glassmorphic card that shows either the current, upcoming, or
 * "no more lectures" state. Uses LinearGradient backgrounds, the subject
 * color palette, and a gentle fade-in + slide-up entrance animation.
 */

import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ResolvedLecture } from "../types/timetable";
import {
  Colors,
  Typography,
  Spacing,
  BorderRadius,
  Shadows,
  getSubjectColor,
  withOpacity,
} from "../constants/theme";
import { formatTimeRange, formatMinutesRemaining } from "../utils/timeUtils";

// ─── Props ────────────────────────────────────────────────────────────────────

export interface LectureCardProps {
  lecture: ResolvedLecture | null;
  status: "current" | "upcoming" | "none";
  minutesUntil?: number;
  timeProgress?: number;
}

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// ─── Component ────────────────────────────────────────────────────────────────

export default function LectureCard({
  lecture,
  status,
  minutesUntil,
  timeProgress,
}: LectureCardProps) {
  // Entrance animation
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    fadeAnim.setValue(0);
    slideAnim.setValue(24);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, [lecture?.courseCode, status]);

  // ── No lectures ───────────────────────────────────────────────────
  if (status === "none" || !lecture) {
    return (
      <Animated.View
        style={[
          styles.container,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
        ]}
      >
        <LinearGradient
          colors={[Colors.surfaceElevated, Colors.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradient}
        >
          <View style={styles.noneContent}>
            <Text style={styles.noneEmoji}>🎉</Text>
            <Text style={styles.noneTitle}>No more lectures today</Text>
            <Text style={styles.noneSubtitle}>
              Enjoy the rest of your day!
            </Text>
          </View>
        </LinearGradient>
      </Animated.View>
    );
  }

  const subjectColor = getSubjectColor(lecture.subject);
  const isCurrent = status === "current";

  return (
    <Animated.View
      style={[
        styles.container,
        isCurrent && Shadows.glow(Colors.nowGlow),
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
      ]}
    >
      <LinearGradient
        colors={[
          withOpacity(subjectColor, 0.15),
          withOpacity(subjectColor, 0.04),
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradient}
      >
        {/* Accent bar */}
        <View
          style={[styles.accentBar, { backgroundColor: subjectColor }]}
        />

        {/* Header row: badge + type */}
        <View style={styles.headerRow}>
          {isCurrent ? (
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: withOpacity(Colors.now, 0.15),
                  borderColor: withOpacity(Colors.now, 0.3),
                },
              ]}
            >
              <View style={styles.liveDot} />
              <Text style={[styles.badgeText, { color: Colors.now }]}>
                Happening Now
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: withOpacity(Colors.upcoming, 0.15),
                  borderColor: withOpacity(Colors.upcoming, 0.3),
                },
              ]}
            >
              <Text style={[styles.badgeText, { color: Colors.primaryLight }]}>
                Up Next
              </Text>
            </View>
          )}

          <View
            style={[
              styles.typePill,
              {
                backgroundColor: withOpacity(subjectColor, 0.15),
              },
            ]}
          >
            <Text style={[styles.typePillText, { color: subjectColor }]}>
              {lecture.isLab ? "LAB" : "THEORY"}
            </Text>
          </View>
        </View>

        {/* Subject name */}
        <Text style={[styles.subjectName, { color: subjectColor }]}>
          {lecture.subject}
        </Text>
        <Text style={styles.fullName} numberOfLines={1}>
          {lecture.fullName}
        </Text>

        {/* Details row */}
        <View style={styles.detailsRow}>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Room</Text>
            <Text style={styles.detailValue}>{lecture.room}</Text>
          </View>
          <View style={styles.detailDivider} />
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Faculty</Text>
            <Text style={styles.detailValue}>{lecture.faculty}</Text>
          </View>
          <View style={styles.detailDivider} />
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Time</Text>
            <Text style={styles.detailValue}>
              {formatTimeRange(lecture.startTime, lecture.endTime)}
            </Text>
          </View>
        </View>

        {/* Countdown / progress */}
        {isCurrent && timeProgress != null && (
          <View style={styles.progressSection}>
            <View style={styles.progressRow}>
              <Text style={styles.progressLabel}>Time remaining</Text>
              <Text style={[styles.progressValue, { color: Colors.now }]}>
                {minutesUntil != null
                  ? formatMinutesRemaining(minutesUntil)
                  : `${Math.round((1 - timeProgress) * 100)}%`}
              </Text>
            </View>
            <View style={styles.progressBarBg}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${Math.round(timeProgress * 100)}%`,
                    backgroundColor: subjectColor,
                  },
                ]}
              />
            </View>
          </View>
        )}

        {!isCurrent && minutesUntil != null && (
          <View style={styles.countdownRow}>
            <Text style={styles.countdownLabel}>Starts in</Text>
            <Text style={[styles.countdownValue, { color: Colors.primaryLight }]}>
              {formatMinutesRemaining(minutesUntil)}
            </Text>
          </View>
        )}
      </LinearGradient>
    </Animated.View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    marginHorizontal: Spacing.lg,
    borderRadius: BorderRadius.xl,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    ...Shadows.md,
  },
  gradient: {
    padding: Spacing.xl,
    position: "relative",
  },
  accentBar: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 4,
    height: "100%",
    borderTopLeftRadius: BorderRadius.xl,
    borderBottomLeftRadius: BorderRadius.xl,
  },

  // ── Header ──────────────────────────────────────────
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.now,
    marginRight: Spacing.xs + 2,
  },
  badgeText: {
    ...Typography.caption,
    fontWeight: "700",
  },
  typePill: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.pill,
  },
  typePillText: {
    ...Typography.tiny,
    fontWeight: "700",
    letterSpacing: 1,
  },

  // ── Subject ─────────────────────────────────────────
  subjectName: {
    ...Typography.hero,
    marginBottom: Spacing.xs,
  },
  fullName: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginBottom: Spacing.lg,
  },

  // ── Details ─────────────────────────────────────────
  detailsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: withOpacity("#000000", 0.15),
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  detailItem: {
    flex: 1,
    alignItems: "center",
  },
  detailLabel: {
    ...Typography.tiny,
    color: Colors.textMuted,
    marginBottom: Spacing.xs,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  detailValue: {
    ...Typography.bodyBold,
    color: Colors.textPrimary,
  },
  detailDivider: {
    width: 1,
    height: 28,
    backgroundColor: withOpacity("#FFFFFF", 0.08),
  },

  // ── Progress (current) ─────────────────────────────
  progressSection: {
    marginTop: Spacing.xs,
  },
  progressRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  progressLabel: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  progressValue: {
    ...Typography.caption,
    fontWeight: "700",
  },
  progressBarBg: {
    height: 4,
    borderRadius: 2,
    backgroundColor: withOpacity("#FFFFFF", 0.08),
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: 2,
  },

  // ── Countdown (upcoming) ───────────────────────────
  countdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: Spacing.xs,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: withOpacity("#FFFFFF", 0.06),
  },
  countdownLabel: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  countdownValue: {
    ...Typography.h3,
    fontWeight: "700",
  },

  // ── None state ─────────────────────────────────────
  noneContent: {
    alignItems: "center",
    paddingVertical: Spacing.xxxl,
  },
  noneEmoji: {
    fontSize: 48,
    marginBottom: Spacing.lg,
  },
  noneTitle: {
    ...Typography.h2,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  noneSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
});
