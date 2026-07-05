import React, { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as DocumentPicker from "expo-document-picker";
import {
  Colors,
  Typography,
  Spacing,
  BorderRadius,
  Shadows,
} from "../src/constants/theme";
import {
  saveTimetable,
  loadSettings,
  saveSettings,
  hasTimetable as checkHasTimetable,
} from "../src/services/StorageService";
import { scheduleLectureNotifications } from "../src/services/NotificationService";
import { PdfParserWebView, extractTextFromPdf } from "../src/parser/PdfExtractor";
import { parseTimetable } from "../src/parser/TimetableParser";
import BatchSelector from "../src/components/BatchSelector";
import type { Timetable } from "../src/types/timetable";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

type ImportState =
  | "idle"
  | "picking"
  | "extracting"
  | "parsing"
  | "preview"
  | "success"
  | "error";

export default function ImportScreen() {
  const [state, setState] = useState<ImportState>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [parsedTimetable, setParsedTimetable] = useState<Timetable | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);
  const [hasExisting, setHasExisting] = useState(false);
  const router = useRouter();

  // Check if there's an existing timetable
  React.useEffect(() => {
    setHasExisting(checkHasTimetable());
  }, []);

  const handlePickPdf = useCallback(async () => {
    try {
      setState("picking");
      setErrorMsg("");
      setWarnings([]);

      const result = await DocumentPicker.getDocumentAsync({
        type: "application/pdf",
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        setState("idle");
        return;
      }

      const file = result.assets[0];
      if (!file || !file.uri) {
        setState("error");
        setErrorMsg("Could not read the selected file.");
        return;
      }

      // Step 1: Extract text from PDF
      setState("extracting");
      const { items, pageWidth, pageHeight } = await extractTextFromPdf(file.uri);

      if (items.length === 0) {
        setState("error");
        setErrorMsg(
          "Could not extract any text from the PDF. Make sure it's a valid timetable PDF (not a scanned image)."
        );
        return;
      }

      // Step 2: Parse the timetable
      setState("parsing");
      const parseResult = parseTimetable(items, pageWidth, pageHeight);

      if (!parseResult.success || !parseResult.timetable) {
        setState("error");
        setErrorMsg(
          parseResult.errors.join("\n") ||
            "Failed to parse the timetable. The PDF format may not be supported."
        );
        return;
      }

      // Step 3: Show preview
      setParsedTimetable(parseResult.timetable);
      setWarnings(parseResult.warnings);
      setState("preview");
    } catch (err: any) {
      setState("error");
      setErrorMsg(err?.message || "An unexpected error occurred.");
    }
  }, []);

  const handleConfirm = useCallback(() => {
    if (!parsedTimetable || !selectedBatch) {
      Alert.alert("Select Batch", "Please select your batch before confirming.");
      return;
    }

    // Save timetable and settings
    saveTimetable(parsedTimetable);
    const settings = loadSettings();
    const updatedSettings = { ...settings, selectedBatch };
    saveSettings(updatedSettings);

    // Schedule reminders if notifications are enabled
    if (updatedSettings.notificationsEnabled) {
      scheduleLectureNotifications(
        parsedTimetable,
        selectedBatch,
        updatedSettings.notificationMinutesBefore
      ).catch((err) => console.error("Error scheduling notifications", err));
    }

    setState("success");

    // Navigate to home after a brief delay
    setTimeout(() => {
      router.replace("/");
    }, 1500);
  }, [parsedTimetable, selectedBatch, router]);

  const handleReset = useCallback(() => {
    setState("idle");
    setParsedTimetable(null);
    setSelectedBatch(null);
    setErrorMsg("");
    setWarnings([]);
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <PdfParserWebView />
      <LinearGradient
        colors={[Colors.background, "#0F1729", Colors.background]}
        style={styles.gradientBg}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Import Timetable</Text>
            <Text style={styles.headerSubtitle}>
              Select your CHARUSAT timetable PDF
            </Text>
          </View>

          {/* Status indicator */}
          {(state === "extracting" || state === "parsing") && (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.loadingText}>
                {state === "extracting"
                  ? "Extracting text from PDF..."
                  : "Parsing timetable structure..."}
              </Text>
              <Text style={styles.loadingSubtext}>
                This may take a few seconds
              </Text>
            </View>
          )}

          {/* Error state */}
          {state === "error" && (
            <View style={styles.errorCard}>
              <Ionicons
                name="alert-circle"
                size={48}
                color={Colors.error}
              />
              <Text style={styles.errorTitle}>Import Failed</Text>
              <Text style={styles.errorText}>{errorMsg}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={handleReset}
              >
                <Text style={styles.retryButtonText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Success state */}
          {state === "success" && (
            <View style={styles.successCard}>
              <Text style={styles.successEmoji}>✅</Text>
              <Text style={styles.successTitle}>Timetable Imported!</Text>
              <Text style={styles.successSubtitle}>
                Redirecting to home...
              </Text>
            </View>
          )}

          {/* Preview state */}
          {state === "preview" && parsedTimetable && (
            <View>
              {/* Warnings */}
              {warnings.length > 0 && (
                <View style={styles.warningsCard}>
                  <Text style={styles.warningsTitle}>
                    ⚠️ Parsing Warnings
                  </Text>
                  {warnings.map((w, i) => (
                    <Text key={i} style={styles.warningText}>
                      • {w}
                    </Text>
                  ))}
                </View>
              )}

              {/* Metadata */}
              <View style={styles.previewCard}>
                <Text style={styles.previewTitle}>📋 Parsed Successfully</Text>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Semester</Text>
                  <Text style={styles.metaValue}>
                    {parsedTimetable.metadata.semester || "—"}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Division</Text>
                  <Text style={styles.metaValue}>
                    {parsedTimetable.metadata.division || "—"}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Academic Year</Text>
                  <Text style={styles.metaValue}>
                    {parsedTimetable.metadata.academicYear || "—"}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Courses Found</Text>
                  <Text style={styles.metaValue}>
                    {Object.keys(parsedTimetable.courses).length}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Batches</Text>
                  <Text style={styles.metaValue}>
                    {parsedTimetable.batches.join(", ")}
                  </Text>
                </View>
              </View>

              {/* Course List */}
              <View style={styles.previewCard}>
                <Text style={styles.previewTitle}>📚 Courses</Text>
                {Object.values(parsedTimetable.courses).map((course) => (
                  <View key={course.code} style={styles.courseRow}>
                    <Text style={styles.courseCode}>{course.shortName}</Text>
                    <Text style={styles.courseName}>{course.fullName}</Text>
                  </View>
                ))}
              </View>

              {/* Batch Selection */}
              <View style={styles.previewCard}>
                <Text style={styles.previewTitle}>🎯 Select Your Batch</Text>
                <Text style={styles.batchHint}>
                  Choose the batch you belong to
                </Text>
                <View style={styles.batchSelectorWrap}>
                  <BatchSelector
                    batches={parsedTimetable.batches}
                    selected={selectedBatch}
                    onSelect={setSelectedBatch}
                  />
                </View>
              </View>

              {/* Confirm / Cancel */}
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={handleReset}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.confirmButton,
                    !selectedBatch && styles.confirmButtonDisabled,
                  ]}
                  onPress={handleConfirm}
                  disabled={!selectedBatch}
                >
                  <LinearGradient
                    colors={
                      selectedBatch
                        ? Colors.gradientPrimary
                        : [Colors.textMuted, Colors.textMuted]
                    }
                    style={styles.confirmGradient}
                  >
                    <Text style={styles.confirmButtonText}>
                      Confirm & Import
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Idle / Pick button */}
          {(state === "idle" || state === "picking") && (
            <View>
              {hasExisting && (
                <View style={styles.existingCard}>
                  <Ionicons
                    name="information-circle"
                    size={20}
                    color={Colors.secondary}
                  />
                  <Text style={styles.existingText}>
                    You already have a timetable imported. Importing a new one
                    will replace it.
                  </Text>
                </View>
              )}

              <TouchableOpacity
                style={styles.pickButton}
                onPress={handlePickPdf}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={Colors.gradientPrimary}
                  style={styles.pickGradient}
                >
                  <Ionicons
                    name="document-attach"
                    size={32}
                    color="#FFF"
                  />
                  <Text style={styles.pickTitle}>Select PDF File</Text>
                  <Text style={styles.pickSubtitle}>
                    Choose your timetable PDF from your device
                  </Text>
                </LinearGradient>
              </TouchableOpacity>

              <View style={styles.tipsCard}>
                <Text style={styles.tipsTitle}>💡 Tips</Text>
                <Text style={styles.tipText}>
                  • Use the official CHARUSAT timetable PDF
                </Text>
                <Text style={styles.tipText}>
                  • Make sure the PDF is not a scanned image
                </Text>
                <Text style={styles.tipText}>
                  • The PDF should have a table format with days and time slots
                </Text>
              </View>
            </View>
          )}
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
  header: { marginBottom: Spacing.xxl },
  headerTitle: {
    ...Typography.h1,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  headerSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  loadingCard: {
    backgroundColor: Colors.surfaceGlass,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xxxl,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    alignItems: "center",
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  loadingSubtext: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  errorCard: {
    backgroundColor: Colors.surfaceGlass,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xxl,
    borderWidth: 1,
    borderColor: Colors.error + "33",
    alignItems: "center",
    gap: Spacing.md,
  },
  errorTitle: {
    ...Typography.h2,
    color: Colors.error,
  },
  errorText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
  },
  retryButton: {
    backgroundColor: Colors.error + "22",
    borderRadius: BorderRadius.pill,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
  },
  retryButtonText: {
    ...Typography.bodyBold,
    color: Colors.error,
  },
  successCard: {
    backgroundColor: Colors.surfaceGlass,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xxxl,
    borderWidth: 1,
    borderColor: Colors.success + "33",
    alignItems: "center",
    gap: Spacing.sm,
  },
  successEmoji: { fontSize: 48 },
  successTitle: {
    ...Typography.h2,
    color: Colors.success,
  },
  successSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  warningsCard: {
    backgroundColor: Colors.warning + "11",
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.warning + "33",
    marginBottom: Spacing.lg,
  },
  warningsTitle: {
    ...Typography.bodyBold,
    color: Colors.warning,
    marginBottom: Spacing.sm,
  },
  warningText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  previewCard: {
    backgroundColor: Colors.surfaceGlass,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    marginBottom: Spacing.lg,
  },
  previewTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
  },
  metaLabel: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  metaValue: {
    ...Typography.caption,
    color: Colors.textPrimary,
    fontWeight: "600",
  },
  courseRow: {
    flexDirection: "row",
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
    gap: Spacing.md,
  },
  courseCode: {
    ...Typography.bodyBold,
    color: Colors.primaryLight,
    width: 60,
  },
  courseName: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  batchHint: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginBottom: Spacing.md,
  },
  batchSelectorWrap: { marginTop: Spacing.sm },
  actionRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  cancelButton: {
    flex: 1,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    alignItems: "center",
  },
  cancelButtonText: {
    ...Typography.bodyBold,
    color: Colors.textSecondary,
  },
  confirmButton: {
    flex: 2,
    borderRadius: BorderRadius.md,
    overflow: "hidden",
  },
  confirmButtonDisabled: { opacity: 0.5 },
  confirmGradient: {
    paddingVertical: Spacing.md,
    alignItems: "center",
    borderRadius: BorderRadius.md,
  },
  confirmButtonText: {
    ...Typography.bodyBold,
    color: "#FFF",
  },
  existingCard: {
    flexDirection: "row",
    backgroundColor: Colors.secondary + "11",
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.secondary + "33",
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
    alignItems: "flex-start",
  },
  existingText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  pickButton: {
    borderRadius: BorderRadius.xl,
    overflow: "hidden",
    marginBottom: Spacing.xxl,
    ...Shadows.md,
  },
  pickGradient: {
    padding: Spacing.xxxl,
    alignItems: "center",
    gap: Spacing.md,
  },
  pickTitle: {
    ...Typography.h2,
    color: "#FFF",
  },
  pickSubtitle: {
    ...Typography.body,
    color: "rgba(255,255,255,0.7)",
    textAlign: "center",
  },
  tipsCard: {
    backgroundColor: Colors.surfaceGlass,
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  tipsTitle: {
    ...Typography.bodyBold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  tipText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
});
