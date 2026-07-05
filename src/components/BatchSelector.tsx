/**
 * BatchSelector — Horizontal pill-chip selector for user batch.
 *
 * Selected batch is highlighted with the primary gradient. Unselected
 * batches show a ghost/outlined style. Selection changes animate with
 * a subtle scale + opacity transition.
 */

import React, { useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  Colors,
  Typography,
  Spacing,
  BorderRadius,
  Shadows,
  withOpacity,
} from "../constants/theme";

// ─── Props ────────────────────────────────────────────────────────────────────

export interface BatchSelectorProps {
  batches: string[];
  selected: string | null;
  onSelect: (batch: string) => void;
}

// ─── Individual Pill (animated) ───────────────────────────────────────────────

function BatchPill({
  label,
  isSelected,
  onPress,
}: {
  label: string;
  isSelected: boolean;
  onPress: () => void;
}) {
  const scaleAnim = useRef(new Animated.Value(isSelected ? 1 : 0.95)).current;
  const opacityAnim = useRef(new Animated.Value(isSelected ? 1 : 0.7)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: isSelected ? 1 : 0.95,
        friction: 8,
        tension: 100,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: isSelected ? 1 : 0.7,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isSelected]);

  return (
    <Animated.View
      style={{
        transform: [{ scale: scaleAnim }],
        opacity: opacityAnim,
        marginRight: Spacing.sm,
      }}
    >
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.7}
        style={styles.pillTouchable}
      >
        {isSelected ? (
          <LinearGradient
            colors={Colors.gradientPrimary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.pillSelected}
          >
            <Text style={styles.pillTextSelected}>{label}</Text>
          </LinearGradient>
        ) : (
          <View style={styles.pillUnselected}>
            <Text style={styles.pillTextUnselected}>{label}</Text>
          </View>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function BatchSelector({
  batches,
  selected,
  onSelect,
}: BatchSelectorProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>Your Batch</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {batches.map((batch) => (
          <BatchPill
            key={batch}
            label={batch}
            isSelected={selected === batch}
            onPress={() => onSelect(batch)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.lg,
  },
  label: {
    ...Typography.caption,
    color: Colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: Spacing.sm,
    marginLeft: Spacing.lg,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },

  pillTouchable: {
    borderRadius: BorderRadius.pill,
    overflow: "hidden",
  },
  pillSelected: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm + 2,
    borderRadius: BorderRadius.pill,
    ...Shadows.sm,
  },
  pillUnselected: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm + 2,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    borderColor: withOpacity(Colors.textMuted, 0.3),
    backgroundColor: withOpacity(Colors.surface, 0.5),
  },
  pillTextSelected: {
    ...Typography.bodyBold,
    color: Colors.textPrimary,
  },
  pillTextUnselected: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
});
