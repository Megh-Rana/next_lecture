/**
 * TimelineItem — A single lecture row in the daily timeline.
 *
 * Compact horizontal layout with a colored left bar, time label, and
 * lecture details. Active rows glow; past rows dim.
 */

import React from "react";
import { View, Text, StyleSheet } from "react-native";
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
import { formatTime12h } from "../utils/timeUtils";

// ─── Props ────────────────────────────────────────────────────────────────────

export interface TimelineItemProps {
  lecture: ResolvedLecture;
  isActive: boolean;
  isPast: boolean;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function TimelineItem({
  lecture,
  isActive,
  isPast,
}: TimelineItemProps) {
  const subjectColor = getSubjectColor(lecture.subject);
  const opacity = isPast ? 0.45 : 1;

  return (
    <View
      style={[
        styles.container,
        isActive && {
          backgroundColor: withOpacity(subjectColor, 0.08),
          borderColor: withOpacity(subjectColor, 0.2),
          ...Shadows.glow(withOpacity(subjectColor, 0.25)),
        },
        isPast && styles.pastContainer,
      ]}
    >
      {/* Colored left bar */}
      <View
        style={[
          styles.colorBar,
          {
            backgroundColor: isPast
              ? Colors.past
              : isActive
              ? subjectColor
              : withOpacity(subjectColor, 0.6),
          },
        ]}
      />

      {/* Time column */}
      <View style={styles.timeColumn}>
        <Text
          style={[
            styles.timeText,
            { opacity },
            isActive && { color: subjectColor, fontWeight: "700" },
          ]}
        >
          {formatTime12h(lecture.startTime)}
        </Text>
      </View>

      {/* Details column */}
      <View style={[styles.detailsColumn, { opacity }]}>
        <View style={styles.topRow}>
          <Text
            style={[
              styles.subjectText,
              isActive && { color: subjectColor },
            ]}
            numberOfLines={1}
          >
            {lecture.subject}
          </Text>
          {lecture.isLab && (
            <View
              style={[
                styles.labBadge,
                {
                  backgroundColor: withOpacity(subjectColor, 0.15),
                },
              ]}
            >
              <Text style={[styles.labBadgeText, { color: subjectColor }]}>
                LAB
              </Text>
            </View>
          )}
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaText}>📍 {lecture.room}</Text>
          <Text style={styles.metaDot}>·</Text>
          <Text style={styles.metaText}>{lecture.faculty}</Text>
        </View>
      </View>

      {/* Active indicator dot */}
      {isActive && (
        <View style={[styles.activeDot, { backgroundColor: subjectColor }]} />
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    overflow: "hidden",
    minHeight: 60,
  },
  pastContainer: {
    backgroundColor: withOpacity(Colors.card, 0.5),
  },

  // ── Color bar ───────────────────────────────────────
  colorBar: {
    width: 4,
    alignSelf: "stretch",
  },

  // ── Time ────────────────────────────────────────────
  timeColumn: {
    width: 76,
    paddingHorizontal: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  timeText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: "600",
  },

  // ── Details ─────────────────────────────────────────
  detailsColumn: {
    flex: 1,
    paddingVertical: Spacing.md,
    paddingRight: Spacing.md,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  subjectText: {
    ...Typography.bodyBold,
    color: Colors.textPrimary,
  },
  labBadge: {
    marginLeft: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 1,
    borderRadius: BorderRadius.pill,
  },
  labBadgeText: {
    ...Typography.tiny,
    fontWeight: "700",
    letterSpacing: 0.8,
  },

  metaRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  metaText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  metaDot: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginHorizontal: Spacing.xs + 2,
  },

  // ── Active dot ──────────────────────────────────────
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: Spacing.md,
  },
});
