import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Switch,
  Alert,
  ScrollView,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import {
  Colors,
  Typography,
  Spacing,
  BorderRadius,
} from "../src/constants/theme";
import {
  loadSettings,
  saveSettings,
  clearAll,
  hasTimetable,
  loadTimetable,
} from "../src/services/StorageService";
import {
  scheduleLectureNotifications,
  cancelAllNotifications,
} from "../src/services/NotificationService";
import BatchSelector from "../src/components/BatchSelector";
import type { AppSettings, Timetable } from "../src/types/timetable";
import { useRouter } from "expo-router";

export default function SettingsScreen() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [timetable, setTimetable] = useState<Timetable | null>(null);
  const router = useRouter();

  useEffect(() => {
    setSettings(loadSettings());
    setTimetable(loadTimetable());
  }, []);

  const updateSetting = <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) => {
    if (!settings) return;
    const newSettings = { ...settings, [key]: value };
    saveSettings(newSettings);
    setSettings(newSettings);

    // Apply notification changes
    if (timetable && newSettings.selectedBatch) {
      if (newSettings.notificationsEnabled) {
        scheduleLectureNotifications(
          timetable,
          newSettings.selectedBatch,
          newSettings.notificationMinutesBefore
        ).catch((err) => console.error("Error scheduling notifications", err));
      } else {
        cancelAllNotifications().catch((err) =>
          console.error("Error cancelling notifications", err)
        );
      }
    }
  };

  const handleClearData = () => {
    Alert.alert(
      "Clear All Data",
      "This will remove your imported timetable and all settings. Are you sure?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: () => {
            cancelAllNotifications().catch(() => {});
            clearAll();
            setSettings(loadSettings());
            setTimetable(null);
            Alert.alert("Done", "All data has been cleared.");
          },
        },
      ]
    );
  };

  if (!settings) return null;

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
        >
          <Text style={styles.headerTitle}>Settings</Text>

          {/* Batch Selection */}
          {timetable && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your Batch</Text>
              <View style={styles.card}>
                <Text style={styles.cardLabel}>
                  Select the batch you belong to
                </Text>
                <View style={styles.batchWrap}>
                  <BatchSelector
                    batches={timetable.batches}
                    selected={settings.selectedBatch}
                    onSelect={(batch: string) => updateSetting("selectedBatch", batch)}
                  />
                </View>
              </View>
            </View>
          )}

          {/* Notifications */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notifications</Text>
            <View style={styles.card}>
              <View style={styles.settingRow}>
                <View style={styles.settingInfo}>
                  <Ionicons
                    name="notifications-outline"
                    size={20}
                    color={Colors.textSecondary}
                  />
                  <Text style={styles.settingLabel}>
                    Lecture Reminders
                  </Text>
                </View>
                <Switch
                  value={settings.notificationsEnabled}
                  onValueChange={(v) =>
                    updateSetting("notificationsEnabled", v)
                  }
                  trackColor={{
                    false: Colors.textMuted,
                    true: Colors.primary + "88",
                  }}
                  thumbColor={
                    settings.notificationsEnabled
                      ? Colors.primary
                      : Colors.textSecondary
                  }
                />
              </View>
              <Text style={styles.settingHint}>
                Get a silent notification before each lecture
              </Text>

              {settings.notificationsEnabled && (
                <View style={styles.minutesPicker}>
                  <Text style={styles.minutesLabel}>Remind me</Text>
                  <View style={styles.minutesOptions}>
                    {[5, 10, 15].map((mins) => (
                      <TouchableOpacity
                        key={mins}
                        onPress={() =>
                          updateSetting("notificationMinutesBefore", mins)
                        }
                        style={[
                          styles.minuteOption,
                          settings.notificationMinutesBefore === mins &&
                            styles.minuteOptionActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.minuteOptionText,
                            settings.notificationMinutesBefore === mins &&
                              styles.minuteOptionTextActive,
                          ]}
                        >
                          {mins} min
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={styles.minutesSuffix}>before class</Text>
                </View>
              )}
            </View>
          </View>

          {/* Timetable Management */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Timetable</Text>
            <View style={styles.card}>
              {timetable ? (
                <>
                  <View style={styles.ttInfo}>
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={Colors.success}
                    />
                    <Text style={styles.ttInfoText}>
                      Timetable imported:{" "}
                      {timetable.metadata.division
                        ? `Division ${timetable.metadata.division}`
                        : "Active"}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.changeButton}
                    onPress={() => router.push("/import")}
                  >
                    <Ionicons
                      name="swap-horizontal"
                      size={18}
                      color={Colors.primary}
                    />
                    <Text style={styles.changeButtonText}>
                      Change Timetable
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  style={styles.importRow}
                  onPress={() => router.push("/import")}
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={20}
                    color={Colors.primary}
                  />
                  <Text style={styles.importRowText}>
                    Import Timetable
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Danger Zone */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data</Text>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.dangerRow}
                onPress={handleClearData}
              >
                <Ionicons
                  name="trash-outline"
                  size={20}
                  color={Colors.error}
                />
                <Text style={styles.dangerText}>Clear All Data</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* About */}
          <View style={styles.aboutSection}>
            <Text style={styles.aboutTitle}>NextLecture</Text>
            <Text style={styles.aboutVersion}>Version 1.0.0</Text>
            <Text style={styles.aboutDesc}>
              Never miss a lecture again. Built for CHARUSAT students.
            </Text>
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  gradientBg: { flex: 1 },
  scrollView: { flex: 1 },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.huge,
    paddingBottom: 100,
  },
  headerTitle: {
    ...Typography.h1,
    color: Colors.textPrimary,
    marginBottom: Spacing.xxl,
  },
  section: { marginBottom: Spacing.xl },
  sectionTitle: {
    ...Typography.caption,
    color: Colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: Spacing.sm,
    marginLeft: Spacing.xs,
  },
  card: {
    backgroundColor: Colors.surfaceGlass,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  cardLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  batchWrap: { marginTop: Spacing.xs },
  settingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  settingInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  settingLabel: {
    ...Typography.body,
    color: Colors.textPrimary,
  },
  settingHint: {
    ...Typography.tiny,
    color: Colors.textMuted,
    marginTop: Spacing.xs,
  },
  minutesPicker: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  minutesLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  minutesOptions: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  minuteOption: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  minuteOptionActive: {
    backgroundColor: Colors.primary + "22",
    borderColor: Colors.primary + "66",
  },
  minuteOptionText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  minuteOptionTextActive: {
    color: Colors.primaryLight,
    fontWeight: "700",
  },
  minutesSuffix: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  ttInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  ttInfoText: {
    ...Typography.body,
    color: Colors.textPrimary,
  },
  changeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    backgroundColor: Colors.primary + "11",
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primary + "33",
  },
  changeButtonText: {
    ...Typography.bodyBold,
    color: Colors.primary,
  },
  importRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  importRowText: {
    ...Typography.body,
    color: Colors.primary,
  },
  dangerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  dangerText: {
    ...Typography.body,
    color: Colors.error,
  },
  aboutSection: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    marginTop: Spacing.xl,
  },
  aboutTitle: {
    ...Typography.h2,
    color: Colors.textMuted,
  },
  aboutVersion: {
    ...Typography.tiny,
    color: Colors.textMuted,
    marginTop: 2,
  },
  aboutDesc: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: Spacing.sm,
    textAlign: "center",
  },
});
