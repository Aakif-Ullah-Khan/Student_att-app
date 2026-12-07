import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams, type Href } from "expo-router";
import { supportsLiquidGlass } from "@/components/LiquidGlassSurface";
import { SyncStatusBanner } from "@/components/SyncStatusBanner";
import { useAuth } from "@/context/auth-context";
import { useClasses, type AttendanceStatus } from "@/context/classes-context";
import { getFirebaseAuthErrorMessage } from "@/lib/authErrors";

const STATUS_OPTIONS: {
  value: AttendanceStatus;
  label: string;
  activeBg: string;
  activeBorder: string;
  activeText: string;
}[] = [
  {
    value: "present",
    label: "Present",
    activeBg: "#ECFDF5",
    activeBorder: "#6EE7B7",
    activeText: "#047857",
  },
  {
    value: "absent",
    label: "Absent",
    activeBg: "#FEF2F2",
    activeBorder: "#FCA5A5",
    activeText: "#B91C1C",
  },
  {
    value: "late",
    label: "Late",
    activeBg: "#FFFBEB",
    activeBorder: "#FCD34D",
    activeText: "#B45309",
  },
];

export default function ClassStudentsScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const resolvedClassId = Array.isArray(classId) ? classId[0] : (classId ?? "");

  const { appSettings } = useAuth();
  const {
    getClassById,
    saveClassAttendance,
    getDraftForClass,
    setDraftForClass,
    clearDraftForClass,
    isLoading,
    todayDateKey,
  } = useClasses();
  const classSession = getClassById(resolvedClassId);

  const draftStatuses = getDraftForClass(resolvedClassId) ?? {};
  const [searchQuery, setSearchQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [savedMode, setSavedMode] = useState<"synced" | "offline" | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isIos = Platform.OS === "ios";
  const useGlass = supportsLiquidGlass();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/home" as Href);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.safeArea}>
        {isIos ? (
          <>
            <Stack.Header
              transparent
              blurEffect={!useGlass ? "systemChromeMaterial" : undefined}
              style={{ color: "#4F46E5", shadowColor: "transparent" }}
            />
            <Stack.Title>Loading...</Stack.Title>
          </>
        ) : null}
        <SafeAreaView
          style={styles.safeArea}
          edges={isIos ? [] : ["top"]}
        >
          <StatusBar style="dark" />
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="large" color="#4F46E5" />
            <Text style={[styles.emptyTitle, { marginTop: 14 }]}>
              Loading Class Roster...
            </Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (!classSession) {
    return (
      <View style={styles.safeArea}>
        {isIos ? (
          <>
            <Stack.Header
              transparent
              blurEffect={!useGlass ? "systemChromeMaterial" : undefined}
              style={{ color: "#4F46E5", shadowColor: "transparent" }}
            />
            <Stack.Title>Class Not Assigned</Stack.Title>
          </>
        ) : null}
        <SafeAreaView
          style={styles.safeArea}
          edges={isIos ? [] : ["top"]}
        >
          <StatusBar style="dark" />
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="alert-circle-outline" size={32} color="#4F46E5" />
            </View>
            <Text style={styles.emptyTitle}>Class Not Assigned</Text>
            <Text style={styles.emptySubtitle}>
              This class is either not assigned to your account or has been
              archived by the administrator.
            </Text>
            <Pressable style={styles.emptyBackButton} onPress={handleBack}>
              <Text style={styles.emptyBackButtonText}>Back to Home</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const availableOptions = appSettings.enableLateStatus
    ? STATUS_OPTIONS
    : STATUS_OPTIONS.filter((option) => option.value !== "late");

  const effectiveStudents = classSession.students.map((student) => ({
    ...student,
    status: draftStatuses[student.id] ?? student.status,
  }));

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredStudents = normalizedQuery
    ? effectiveStudents.filter(
        (student) =>
          student.name.toLowerCase().includes(normalizedQuery) ||
          student.rollNo.toLowerCase().includes(normalizedQuery)
      )
    : effectiveStudents;

  const presentCount = effectiveStudents.filter(
    (student) => student.status === "present"
  ).length;
  const absentCount = effectiveStudents.filter(
    (student) => student.status === "absent"
  ).length;
  const lateCount = effectiveStudents.filter(
    (student) => student.status === "late"
  ).length;

  const isLocked = classSession.isLocked;
  const hasStudents = classSession.students.length > 0;
  const canEdit = !isLocked && hasStudents && !isSaving;
  const hasDraftChanges = Object.keys(draftStatuses).length > 0;

  const handleSelectStatus = (studentId: string, status: AttendanceStatus) => {
    if (!canEdit) return;
    setSavedMode(null);
    setSaveError(null);
    setDraftForClass(resolvedClassId, {
      ...draftStatuses,
      [studentId]: status,
    });
  };

  const handleMarkAllPresent = () => {
    if (!canEdit) return;
    setSavedMode(null);
    setSaveError(null);
    const next: Record<string, AttendanceStatus> = {};
    for (const student of classSession.students) {
      next[student.id] = "present";
    }
    setDraftForClass(resolvedClassId, next);
  };

  const handleResetChanges = () => {
    if (!canEdit || !hasDraftChanges) return;
    setSavedMode(null);
    setSaveError(null);
    clearDraftForClass(resolvedClassId);
  };

  const handleSaveAttendance = async () => {
    if (!canEdit) return;
    setSavedMode(null);
    setSaveError(null);
    setIsSaving(true);
    try {
      const result = await saveClassAttendance(
        classSession.id,
        effectiveStudents
      );
      setSavedMode(result.queuedOffline ? "offline" : "synced");
    } catch (error) {
      setSaveError(getFirebaseAuthErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const isQueuedOffline =
    classSession.syncStatus === "pending" ||
    classSession.syncStatus === "syncing";

  const classTitle = classSession.section
    ? `${classSession.name} (${classSession.section})`
    : classSession.name;

  const iosSaveLabel = isSaving
    ? "Saving..."
    : isLocked
      ? "Locked"
      : classSession.isMarked
        ? "Update"
        : "Save";

  const scrollView = (
    <ScrollView
      style={[styles.scrollView, isIos && styles.scrollViewIos]}
      contentContainerStyle={[
        styles.contentContainer,
        isIos && styles.contentContainerIos,
      ]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
        {/* Top Bar (Android & Web; iOS uses native Liquid Glass Stack.Header) */}
        {!isIos && (
          <View style={styles.topBar}>
            <Pressable
              onPress={handleBack}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.backButtonPressed,
              ]}
              hitSlop={8}
              accessibilityLabel="Back to classes"
            >
              <Ionicons name="chevron-back" size={22} color="#334155" />
            </Pressable>

            <View style={styles.topBarCenter}>
              <Text style={styles.topBarTitle}>{classTitle}</Text>
              <Text style={styles.topBarSubtitle}>{classSession.subject}</Text>
            </View>

            <View style={styles.topBarBadge}>
              <Text style={styles.topBarBadgeText}>
                {classSession.studentCount} Students
              </Text>
            </View>
          </View>
        )}

        {/* Offline / Sync Status Banner */}
        <SyncStatusBanner />

        {/* Class Summary Card */}
        <View style={styles.summaryCard}>
          {isIos && (
            <View style={styles.iosSubheaderRow}>
              <Text style={styles.iosSubjectText}>{classSession.subject}</Text>
              <View style={styles.iosSubheaderBadges}>
                {isQueuedOffline && (
                  <View style={styles.queuedBadge}>
                    <Ionicons
                      name="cloud-upload-outline"
                      size={12}
                      color="#4F46E5"
                    />
                    <Text style={styles.queuedBadgeText}>Queued</Text>
                  </View>
                )}
                <View style={styles.topBarBadge}>
                  <Text style={styles.topBarBadgeText}>
                    {classSession.studentCount} Students
                  </Text>
                </View>
              </View>
            </View>
          )}

          {!isIos && isQueuedOffline && (
            <View style={styles.queuedInlineRow}>
              <Ionicons
                name="cloud-upload-outline"
                size={14}
                color="#4F46E5"
              />
              <Text style={styles.queuedInlineText}>
                Saved offline — waiting to sync
              </Text>
            </View>
          )}

          <View style={styles.summaryMetaRow}>
            <View style={styles.summaryMetaItem}>
              <Ionicons name="calendar-outline" size={14} color="#64748B" />
              <Text style={styles.summaryMetaText}>{todayDateKey}</Text>
            </View>
            <View style={styles.summaryMetaItem}>
              <Ionicons name="time-outline" size={14} color="#64748B" />
              <Text style={styles.summaryMetaText}>
                {classSession.time || "Schedule TBD"}
              </Text>
            </View>
            <View style={styles.summaryMetaItem}>
              <Ionicons name="location-outline" size={14} color="#64748B" />
              <Text style={styles.summaryMetaText}>
                {classSession.room || "Room TBD"}
              </Text>
            </View>
          </View>

          <View style={styles.countsRow}>
            <View style={[styles.countPill, { backgroundColor: "#ECFDF5" }]}>
              <Text style={[styles.countValue, { color: "#047857" }]}>
                {presentCount}
              </Text>
              <Text style={[styles.countLabel, { color: "#047857" }]}>
                Present
              </Text>
            </View>

            <View style={[styles.countPill, { backgroundColor: "#FEF2F2" }]}>
              <Text style={[styles.countValue, { color: "#B91C1C" }]}>
                {absentCount}
              </Text>
              <Text style={[styles.countLabel, { color: "#B91C1C" }]}>
                Absent
              </Text>
            </View>

            {(appSettings.enableLateStatus || lateCount > 0) && (
              <View style={[styles.countPill, { backgroundColor: "#FFFBEB" }]}>
                <Text style={[styles.countValue, { color: "#B45309" }]}>
                  {lateCount}
                </Text>
                <Text style={[styles.countLabel, { color: "#B45309" }]}>
                  Late
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Locked Notice */}
        {isLocked && (
          <View style={styles.lockedBanner}>
            <Ionicons name="lock-closed" size={18} color="#475569" />
            <Text style={styles.lockedBannerText}>
              Today&apos;s attendance for this class has been locked by your
              administrator and is read-only.
            </Text>
          </View>
        )}

        {/* Sync Conflict Notice */}
        {classSession.syncError &&
          (classSession.syncStatus === "conflict_locked" ||
            classSession.syncStatus === "failed") && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={18} color="#B91C1C" />
              <Text style={styles.errorBannerText}>
                {classSession.syncError}
              </Text>
            </View>
          )}

        {/* Saved Draft Auto-Save Indicator */}
        {hasDraftChanges && canEdit && (
          <View style={styles.draftBanner}>
            <Ionicons name="save-outline" size={16} color="#4338CA" />
            <Text style={styles.draftBannerText}>
              Unsaved changes auto-saved locally on this device. Tap{" "}
              {classSession.isMarked ? "Update" : "Save"} when ready.
            </Text>
          </View>
        )}

        {/* Saved Feedback */}
        {savedMode === "synced" && (
          <View style={styles.savedBanner}>
            <Ionicons name="checkmark-circle" size={18} color="#047857" />
            <Text style={styles.savedBannerText}>
              Attendance saved to Firestore for {classSession.name} (
              {todayDateKey}).
            </Text>
          </View>
        )}

        {savedMode === "offline" && (
          <View style={styles.offlineSavedBanner}>
            <Ionicons name="cloud-upload-outline" size={18} color="#4F46E5" />
            <Text style={styles.offlineSavedBannerText}>
              Saved offline for {classSession.name} ({todayDateKey}). It will
              sync automatically when connected.
            </Text>
          </View>
        )}

        {/* Save Error */}
        {saveError && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color="#B91C1C" />
            <Text style={styles.errorBannerText}>{saveError}</Text>
          </View>
        )}

        {/* Search & Mark All Row (Android & Web; iOS uses native SearchBar & Toolbar) */}
        {!isIos && (
          <View style={styles.toolsRow}>
            <View style={styles.searchContainer}>
              <Ionicons name="search-outline" size={16} color="#94A3B8" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search student or roll no..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery("")} hitSlop={6}>
                  <Ionicons name="close-circle" size={16} color="#94A3B8" />
                </Pressable>
              )}
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.markAllButton,
                pressed && canEdit && styles.markAllButtonPressed,
                !canEdit && styles.disabledOpacity,
              ]}
              onPress={handleMarkAllPresent}
              disabled={!canEdit}
            >
              <Text style={styles.markAllText}>All Present</Text>
            </Pressable>
          </View>
        )}

        {/* Students List */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Students List</Text>
          <Text style={styles.sectionCount}>
            Showing {filteredStudents.length} of {classSession.students.length}
          </Text>
        </View>

        {!classSession.studentsLoaded ? (
          <View style={styles.noMatchCard}>
            <ActivityIndicator size="small" color="#4F46E5" />
            <Text style={[styles.noMatchText, { marginTop: 8 }]}>
              Loading students from Firestore...
            </Text>
          </View>
        ) : !hasStudents ? (
          <View style={styles.noMatchCard}>
            <Ionicons
              name="people-outline"
              size={28}
              color="#64748B"
              style={{ marginBottom: 6 }}
            />
            <Text style={styles.emptyRosterTitle}>No Students Enrolled</Text>
            <Text style={styles.noMatchText}>
              Students for this class can only be added by your administrator in
              the Web Admin Panel.
            </Text>
          </View>
        ) : (
          <View style={styles.studentsList}>
            {filteredStudents.map((student) => {
              const initials =
                student.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part.charAt(0).toUpperCase())
                  .join("") || "S";

              return (
                <View key={student.id} style={styles.studentCard}>
                  <View style={styles.studentTopRow}>
                    <View style={styles.studentInfoRow}>
                      <View style={styles.studentAvatar}>
                        <Text style={styles.studentAvatarText}>{initials}</Text>
                      </View>
                      <View style={styles.studentTextWrap}>
                        <Text style={styles.studentName}>{student.name}</Text>
                        <Text style={styles.studentRoll}>
                          Roll No. {student.rollNo}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.statusButtonsRow}>
                    {availableOptions.map((option) => {
                      const isSelected = student.status === option.value;
                      return (
                        <Pressable
                          key={option.value}
                          style={[
                            styles.statusOptionButton,
                            isSelected && {
                              backgroundColor: option.activeBg,
                              borderColor: option.activeBorder,
                            },
                            isLocked && styles.disabledOpacity,
                          ]}
                          onPress={() =>
                            handleSelectStatus(student.id, option.value)
                          }
                          disabled={!canEdit}
                        >
                          <Text
                            style={[
                              styles.statusOptionText,
                              isSelected && {
                                color: option.activeText,
                                fontWeight: "700",
                              },
                            ]}
                          >
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}

            {filteredStudents.length === 0 && (
              <View style={styles.noMatchCard}>
                <Text style={styles.noMatchText}>
                  No students match &ldquo;{searchQuery.trim()}&rdquo;.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Save Button (Android & Web; iOS uses native floating Liquid Glass bottom toolbar) */}
        {!isIos && (
          <Pressable
            style={({ pressed }) => [
              styles.saveButton,
              pressed && canEdit && styles.saveButtonPressed,
              !canEdit && styles.saveButtonDisabled,
            ]}
            onPress={handleSaveAttendance}
            disabled={!canEdit}
          >
            {isSaving ? (
              <>
                <ActivityIndicator color="#FFFFFF" size="small" />
                <Text style={styles.saveButtonText}>Saving Attendance...</Text>
              </>
            ) : (
              <>
                <Ionicons
                  name={isLocked ? "lock-closed" : "checkmark-done"}
                  size={18}
                  color="#FFFFFF"
                />
                <Text style={styles.saveButtonText}>
                  {isLocked
                    ? "Attendance Locked by Admin"
                    : classSession.isMarked
                      ? `Update ${classSession.name} Attendance`
                      : `Save ${classSession.name} Attendance`}
                </Text>
              </>
            )}
          </Pressable>
        )}
      </ScrollView>
  );

  if (isIos) {
    return (
      <>
        <Stack.Header
          transparent
          blurEffect={!useGlass ? "systemChromeMaterial" : undefined}
          style={{ color: "#4F46E5", shadowColor: "transparent" }}
        />
        <Stack.Title>{classTitle}</Stack.Title>
        <Stack.SearchBar
          placeholder="Search student or roll no..."
          tintColor="#4F46E5"
          onChangeText={(event) => setSearchQuery(event.nativeEvent.text)}
          onCancelButtonPress={() => setSearchQuery("")}
        />
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu
            icon="ellipsis.circle"
            accessibilityLabel="Attendance actions"
          >
            <Stack.Toolbar.MenuAction
              icon="checkmark.circle"
              disabled={!canEdit}
              onPress={handleMarkAllPresent}
            >
              Mark All Present
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              icon="arrow.clockwise"
              disabled={!canEdit || !hasDraftChanges}
              onPress={handleResetChanges}
            >
              Reset Changes
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
        <StatusBar style="dark" />
        {scrollView}
        <Stack.Toolbar placement="bottom">
          <Stack.Toolbar.SearchBarSlot />
          <Stack.Toolbar.Spacer />
          <Stack.Toolbar.Button
            variant="prominent"
            tintColor="#4F46E5"
            disabled={!canEdit}
            onPress={handleSaveAttendance}
          >
            {iosSaveLabel}
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      </>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" />
      {scrollView}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  scrollView: {
    flex: 1,
  },
  scrollViewIos: {
    backgroundColor: "#F8FAFC",
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 36,
  },
  contentContainerIos: {
    paddingTop: 10,
    paddingBottom: 24,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    gap: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
      },
    }),
  },
  backButtonPressed: {
    backgroundColor: "#F1F5F9",
    transform: [{ scale: 0.96 }],
  },
  topBarCenter: {
    flex: 1,
  },
  topBarTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
  },
  topBarSubtitle: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
  },
  topBarBadge: {
    backgroundColor: "#EEF2FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E0E7FF",
  },
  topBarBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4F46E5",
  },
  iosSubheaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    gap: 8,
  },
  iosSubjectText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    flex: 1,
  },
  iosSubheaderBadges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  queuedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 14,
  },
  queuedBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#4F46E5",
  },
  queuedInlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EEF2FF",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
  },
  queuedInlineText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4338CA",
  },
  summaryCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 14,
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: "0 2px 10px rgba(15,23,42,0.04)",
      },
    }),
  },
  summaryMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    marginBottom: 14,
  },
  summaryMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  summaryMetaText: {
    fontSize: 13,
    color: "#64748B",
  },
  countsRow: {
    flexDirection: "row",
    gap: 8,
  },
  countPill: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
  },
  countValue: {
    fontSize: 18,
    fontWeight: "700",
  },
  countLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  lockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    gap: 8,
  },
  lockedBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  savedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    gap: 8,
  },
  savedBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#047857",
  },
  offlineSavedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    gap: 8,
  },
  offlineSavedBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#4338CA",
  },
  draftBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderColor: "#CBD5E1",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
    gap: 8,
  },
  draftBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    gap: 8,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#B91C1C",
  },
  toolsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  searchContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: "#0F172A",
  },
  markAllButton: {
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  markAllButtonPressed: {
    backgroundColor: "#E0E7FF",
  },
  markAllText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4F46E5",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  studentsList: {
    gap: 10,
    marginBottom: 20,
  },
  studentCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  studentTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  studentInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  studentAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
  studentAvatarText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#4F46E5",
  },
  studentTextWrap: {
    flex: 1,
  },
  studentName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  studentRoll: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  statusButtonsRow: {
    flexDirection: "row",
    gap: 8,
  },
  statusOptionButton: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    paddingVertical: 8,
    alignItems: "center",
  },
  statusOptionText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  noMatchCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 20,
  },
  emptyRosterTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },
  noMatchText: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 19,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#4F46E5",
    borderRadius: 12,
    paddingVertical: 14,
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: "#4F46E5",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 3,
      },
      web: {
        boxShadow: "0 4px 12px rgba(79, 70, 229, 0.3)",
      },
    }),
  },
  saveButtonPressed: {
    backgroundColor: "#4338CA",
    transform: [{ scale: 0.99 }],
  },
  saveButtonDisabled: {
    opacity: 0.55,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  disabledOpacity: {
    opacity: 0.55,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 20,
  },
  emptyBackButton: {
    backgroundColor: "#4F46E5",
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  emptyBackButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
