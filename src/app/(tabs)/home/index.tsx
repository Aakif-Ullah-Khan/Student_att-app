import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import {
  LiquidGlassSurface,
  supportsLiquidGlass,
} from "@/components/LiquidGlassSurface";
import { SyncStatusBanner } from "@/components/SyncStatusBanner";
import { UserAvatar } from "@/components/UserAvatar";
import { formatRoleLabel, useAuth } from "@/context/auth-context";
import { useClasses } from "@/context/classes-context";
import { checkInternetReachability } from "@/lib/networkStatus";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function getFormattedDate(): string {
  return new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export default function HomeScreen() {
  const { displayName, user, role, appSettings } = useAuth();
  const { classes, isLoading, errorMessage, syncNow } = useClasses();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const reachable = await checkInternetReachability();
      if (reachable) {
        await syncNow(false);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const teacherName = displayName || user?.displayName || "Teacher";
  const roleLabel = formatRoleLabel(role);
  const useGlass = supportsLiquidGlass();

  const totalClasses = classes.length;
  const completedCount = classes.filter((item) => item.isMarked).length;
  const pendingCount = totalClasses - completedCount;

  const markedSessions = classes.filter((item) => item.isMarked);
  const markedTotalStudents = markedSessions.reduce((sum, cls) => {
    return sum + (cls.todaySession?.summary.total ?? cls.students.length);
  }, 0);
  const markedAttendedStudents = markedSessions.reduce((sum, cls) => {
    if (cls.todaySession) {
      return (
        sum +
        cls.todaySession.summary.present +
        cls.todaySession.summary.late
      );
    }
    return (
      sum + cls.students.filter((student) => student.status !== "absent").length
    );
  }, 0);
  const attendanceRate =
    markedTotalStudents > 0
      ? Math.round((markedAttendedStudents / markedTotalStudents) * 100)
      : 0;

  const showAnnouncement =
    appSettings.announcement.enabled &&
    Boolean(
      appSettings.announcement.title.trim() ||
        appSettings.announcement.message.trim()
    );

  const openClassRoster = (classId: string) => {
    router.push(`/home/${classId}` as Href);
  };

  const openNextPendingClass = () => {
    const nextPending = classes.find((item) => !item.isMarked) ?? classes[0];
    if (nextPending) {
      openClassRoster(nextPending.id);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor="#4F46E5"
            colors={["#4F46E5"]}
          />
        }
      >
        {/* Top Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerTextGroup}>
            <View style={styles.dateRow}>
              <Ionicons name="calendar-outline" size={14} color="#64748B" />
              <Text style={styles.dateText}>{getFormattedDate()}</Text>
              <LiquidGlassSurface
                glassEffectStyle="regular"
                tintColor="#EEF2FF"
                style={styles.rolePill}
                fallbackStyle={styles.rolePillFallback}
              >
                <Text style={styles.rolePillText}>{roleLabel}</Text>
              </LiquidGlassSurface>
            </View>
            <Text style={styles.greeting}>
              {getGreeting()}, {teacherName}
            </Text>
          </View>

          <Pressable
            onPress={() => router.push("/profile" as Href)}
            style={({ pressed }) => [
              styles.avatarButton,
              pressed && styles.avatarButtonPressed,
            ]}
            accessibilityLabel="Open profile"
          >
            <UserAvatar size={44} borderWidth={2} borderColor="#C7D2FE" />
          </Pressable>
        </View>

        {/* Offline / Sync Status Banner */}
        <SyncStatusBanner />

        {/* Remote Admin Announcement Banner */}
        {showAnnouncement && (
          <View style={styles.announcementBanner}>
            <Ionicons name="megaphone-outline" size={18} color="#4F46E5" />
            <View style={styles.announcementBody}>
              {appSettings.announcement.title.trim() ? (
                <Text style={styles.announcementTitle}>
                  {appSettings.announcement.title.trim()}
                </Text>
              ) : null}
              {appSettings.announcement.message.trim() ? (
                <Text style={styles.announcementMessage}>
                  {appSettings.announcement.message.trim()}
                </Text>
              ) : null}
            </View>
          </View>
        )}

        {/* Firestore Sync Error Banner */}
        {errorMessage && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color="#B91C1C" />
            <Text style={styles.errorBannerText}>{errorMessage}</Text>
          </View>
        )}

        {/* Primary Action Banner */}
        <View style={styles.actionBanner}>
          <View style={styles.actionBannerContent}>
            <LiquidGlassSurface
              glassEffectStyle="clear"
              tintColor="rgba(255, 255, 255, 0.22)"
              style={styles.actionBannerIconWrap}
              fallbackStyle={styles.actionBannerIconFallback}
            >
              <Ionicons
                name={
                  totalClasses === 0
                    ? "school-outline"
                    : pendingCount > 0
                      ? "checkmark-done"
                      : "checkmark-circle"
                }
                size={24}
                color={useGlass ? "#FFFFFF" : "#4F46E5"}
              />
            </LiquidGlassSurface>
            <View style={styles.actionBannerTextWrap}>
              <Text style={styles.actionBannerTitle}>
                {isLoading
                  ? "Syncing Your Classes..."
                  : totalClasses === 0
                    ? "No Classes Assigned Yet"
                    : pendingCount > 0
                      ? `${pendingCount} ${pendingCount === 1 ? "Class" : "Classes"} Pending`
                      : "All Attendance Marked"}
              </Text>
              <Text style={styles.actionBannerSubtitle}>
                {isLoading
                  ? "Fetching your assigned classes from Firebase"
                  : totalClasses === 0
                    ? "Classes assigned to you by the Admin will show up here"
                    : pendingCount > 0
                      ? "Tap below or select an assigned class card to mark attendance"
                      : "Great job! Today's attendance sessions are complete"}
              </Text>
            </View>
          </View>

          {totalClasses > 0 && !isLoading && (
            <Pressable
              style={({ pressed }) => [
                styles.actionBannerButtonWrap,
                pressed && styles.actionBannerButtonPressed,
              ]}
              onPress={openNextPendingClass}
            >
              <LiquidGlassSurface
                glassEffectStyle="clear"
                isInteractive
                tintColor="rgba(255, 255, 255, 0.24)"
                style={styles.actionBannerButton}
                fallbackStyle={styles.actionBannerButtonFallback}
              >
                <Text
                  style={[
                    styles.actionBannerButtonText,
                    useGlass && styles.actionBannerButtonTextGlass,
                  ]}
                >
                  {pendingCount > 0 ? "Take Attendance" : "Review Classes"}
                </Text>
                <Ionicons
                  name="arrow-forward"
                  size={16}
                  color={useGlass ? "#FFFFFF" : "#4F46E5"}
                />
              </LiquidGlassSurface>
            </Pressable>
          )}
        </View>

        {/* Summary Stats Row */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: "#EEF2FF" }]}>
              <Ionicons name="book-outline" size={18} color="#4F46E5" />
            </View>
            <Text style={styles.statValue}>{totalClasses}</Text>
            <Text style={styles.statLabel}>Assigned</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: "#ECFDF5" }]}>
              <Ionicons name="stats-chart-outline" size={18} color="#059669" />
            </View>
            <Text style={styles.statValue}>{attendanceRate}%</Text>
            <Text style={styles.statLabel}>Present Rate</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: "#FFFBEB" }]}>
              <Ionicons name="time-outline" size={18} color="#D97706" />
            </View>
            <Text style={styles.statValue}>{pendingCount}</Text>
            <Text style={styles.statLabel}>Pending</Text>
          </View>
        </View>

        {/* Classes List */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Your Assigned Classes</Text>
          <Text style={styles.sectionMeta}>
            {completedCount}/{totalClasses} marked
          </Text>
        </View>

        {isLoading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color="#4F46E5" />
            <Text style={styles.stateTitle}>Loading Assigned Classes</Text>
            <Text style={styles.stateSubtitle}>
              Checking classes assigned by your administrator...
            </Text>
          </View>
        ) : classes.length === 0 ? (
          <View style={styles.stateCard}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="folder-open-outline" size={28} color="#4F46E5" />
            </View>
            <Text style={styles.stateTitle}>No Classes Assigned</Text>
            <Text style={styles.stateSubtitle}>
              Your account is verified and active. Ask your administrator to
              assign classes to your account in the Admin Panel, and they will
              appear here automatically.
            </Text>
          </View>
        ) : (
          <View style={styles.classList}>
            {classes.map((session) => {
              const presentCount = session.todaySession
                ? session.todaySession.summary.present
                : session.students.filter(
                    (student) => student.status === "present"
                  ).length;

              return (
                <Pressable
                  key={session.id}
                  style={({ pressed }) => [
                    styles.classCard,
                    pressed && styles.classCardPressed,
                  ]}
                  onPress={() => openClassRoster(session.id)}
                >
                  <View style={styles.classCardTop}>
                    <View style={styles.badgesLeftRow}>
                      <View style={styles.subjectBadge}>
                        <Text style={styles.subjectBadgeText}>
                          {session.subject}
                        </Text>
                      </View>
                      {session.section ? (
                        <View style={styles.sectionBadge}>
                          <Text style={styles.sectionBadgeText}>
                            Sec {session.section}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {(() => {
                      const hasSyncConflict =
                        session.syncStatus === "conflict_locked" ||
                        session.syncStatus === "failed";
                      const isQueuedOffline =
                        session.syncStatus === "pending" ||
                        session.syncStatus === "syncing";

                      const badgeBgStyle = hasSyncConflict
                        ? styles.statusBadgeConflict
                        : session.isLocked
                          ? styles.statusBadgeLocked
                          : isQueuedOffline
                            ? styles.statusBadgeQueued
                            : session.isMarked
                              ? styles.statusBadgeDone
                              : styles.statusBadgePending;

                      const badgeIcon = hasSyncConflict
                        ? "alert-circle"
                        : session.isLocked
                          ? "lock-closed"
                          : isQueuedOffline
                            ? "cloud-upload-outline"
                            : session.isMarked
                              ? "checkmark-circle"
                              : "time";

                      const badgeColor = hasSyncConflict
                        ? "#B91C1C"
                        : session.isLocked
                          ? "#475569"
                          : isQueuedOffline
                            ? "#4F46E5"
                            : session.isMarked
                              ? "#047857"
                              : "#B45309";

                      const badgeTextStyle = hasSyncConflict
                        ? styles.statusBadgeTextConflict
                        : session.isLocked
                          ? styles.statusBadgeTextLocked
                          : isQueuedOffline
                            ? styles.statusBadgeTextQueued
                            : session.isMarked
                              ? styles.statusBadgeTextDone
                              : styles.statusBadgeTextPending;

                      const badgeLabel = hasSyncConflict
                        ? "Sync Conflict"
                        : session.isLocked
                          ? "Locked"
                          : isQueuedOffline
                            ? "Queued Offline"
                            : session.isMarked
                              ? "Completed"
                              : "Pending";

                      return (
                        <View style={[styles.statusBadge, badgeBgStyle]}>
                          <Ionicons
                            name={badgeIcon}
                            size={13}
                            color={badgeColor}
                          />
                          <Text style={[styles.statusBadgeText, badgeTextStyle]}>
                            {badgeLabel}
                          </Text>
                        </View>
                      );
                    })()}
                  </View>

                  <Text style={styles.classTitle}>{session.name}</Text>

                  <View style={styles.classMetaRow}>
                    <View style={styles.classMetaItem}>
                      <Ionicons name="time-outline" size={14} color="#64748B" />
                      <Text style={styles.classMetaText}>
                        {session.time || "Schedule TBD"}
                      </Text>
                    </View>
                    <View style={styles.classMetaItem}>
                      <Ionicons
                        name="location-outline"
                        size={14}
                        color="#64748B"
                      />
                      <Text style={styles.classMetaText}>
                        {session.room || "Room TBD"}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.classCardFooter}>
                    <View style={styles.classMetaItem}>
                      <Ionicons
                        name="people-outline"
                        size={15}
                        color="#4F46E5"
                      />
                      <Text style={styles.rosterSummary}>
                        {session.isMarked
                          ? `${session.studentCount} Students · ${presentCount} Present`
                          : `${session.studentCount} ${session.studentCount === 1 ? "Student" : "Students"} · Not marked yet`}
                      </Text>
                    </View>

                    <View style={styles.openLinkRow}>
                      <Text style={styles.openLinkText}>
                        {session.isMarked ? "View / Edit" : "Take Attendance"}
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={15}
                        color="#4F46E5"
                      />
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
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
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
    gap: 12,
  },
  headerTextGroup: {
    flex: 1,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  dateText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#64748B",
  },
  rolePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    marginLeft: 4,
  },
  rolePillFallback: {
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#E0E7FF",
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#4F46E5",
  },
  greeting: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.4,
  },
  avatarButton: {
    borderRadius: 22,
  },
  avatarButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  announcementBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  announcementBody: {
    flex: 1,
    gap: 2,
  },
  announcementTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#312E81",
  },
  announcementMessage: {
    fontSize: 12,
    color: "#3730A3",
    lineHeight: 17,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
    color: "#B91C1C",
  },
  actionBanner: {
    backgroundColor: "#4F46E5",
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
    ...Platform.select({
      ios: {
        shadowColor: "#4F46E5",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.25,
        shadowRadius: 12,
      },
      android: {
        elevation: 4,
      },
      web: {
        boxShadow: "0 6px 18px rgba(79, 70, 229, 0.25)",
      },
    }),
  },
  actionBannerContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  actionBannerIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actionBannerIconFallback: {
    backgroundColor: "#EEF2FF",
  },
  actionBannerTextWrap: {
    flex: 1,
  },
  actionBannerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#FFFFFF",
    marginBottom: 2,
  },
  actionBannerSubtitle: {
    fontSize: 13,
    color: "#E0E7FF",
    lineHeight: 18,
  },
  actionBannerButtonWrap: {
    marginTop: 14,
    borderRadius: 12,
  },
  actionBannerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    paddingVertical: 11,
    gap: 6,
  },
  actionBannerButtonFallback: {
    backgroundColor: "#FFFFFF",
  },
  actionBannerButtonPressed: {
    opacity: 0.88,
  },
  actionBannerButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#4F46E5",
  },
  actionBannerButtonTextGlass: {
    color: "#FFFFFF",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 22,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: "0 2px 8px rgba(15,23,42,0.04)",
      },
    }),
  },
  statIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  statValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748B",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#0F172A",
  },
  sectionMeta: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
  },
  stateCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 8,
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
  },
  stateSubtitle: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 19,
    maxWidth: 320,
  },
  classList: {
    gap: 12,
  },
  classCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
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
  classCardPressed: {
    backgroundColor: "#F8FAFC",
    borderColor: "#CBD5E1",
  },
  classCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 8,
  },
  badgesLeftRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    flex: 1,
  },
  subjectBadge: {
    backgroundColor: "#EEF2FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  subjectBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4F46E5",
  },
  sectionBadge: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  sectionBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 4,
  },
  statusBadgeDone: {
    backgroundColor: "#ECFDF5",
  },
  statusBadgePending: {
    backgroundColor: "#FFFBEB",
  },
  statusBadgeLocked: {
    backgroundColor: "#F1F5F9",
  },
  statusBadgeQueued: {
    backgroundColor: "#EEF2FF",
  },
  statusBadgeConflict: {
    backgroundColor: "#FEF2F2",
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: "600",
  },
  statusBadgeTextDone: {
    color: "#047857",
  },
  statusBadgeTextPending: {
    color: "#B45309",
  },
  statusBadgeTextLocked: {
    color: "#475569",
  },
  statusBadgeTextQueued: {
    color: "#4F46E5",
  },
  statusBadgeTextConflict: {
    color: "#B91C1C",
  },
  classTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 8,
  },
  classMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    marginBottom: 12,
  },
  classMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  classMetaText: {
    fontSize: 13,
    color: "#64748B",
  },
  classCardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 8,
  },
  rosterSummary: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  openLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  openLinkText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4F46E5",
  },
});
