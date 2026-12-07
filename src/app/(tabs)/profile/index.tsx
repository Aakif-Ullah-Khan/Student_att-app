import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { Stack, router, type Href } from "expo-router";
import {
  LiquidGlassGroup,
  LiquidGlassSurface,
  supportsLiquidGlass,
} from "@/components/LiquidGlassSurface";
import {
  NativeMoreMenu,
  type NativeMenuActionItem,
} from "@/components/NativeMoreMenu";
import {
  SyncQueueModal,
  formatRelativeSyncTime,
} from "@/components/SyncQueueModal";
import { SyncStatusBanner } from "@/components/SyncStatusBanner";
import { UserAvatar } from "@/components/UserAvatar";
import { formatRoleLabel, useAuth } from "@/context/auth-context";
import { useClasses } from "@/context/classes-context";
import { getFirebaseAuthErrorMessage } from "@/lib/authErrors";
import { checkInternetReachability } from "@/lib/networkStatus";
import {
  loadTeacherPreferences,
  saveTeacherPreferences,
} from "@/lib/offlineStorage";

export default function ProfileScreen() {
  const {
    user,
    userProfile,
    displayName,
    role,
    isOnline,
    hasPendingProfileSync,
    resetPassword,
    signOut,
  } = useAuth();
  const {
    pendingSyncCount,
    conflictCount,
    isSyncing,
    lastSyncedAt,
    syncNow,
    clearOfflineCache,
  } = useClasses();

  const resolvedName =
    userProfile?.name || displayName || user?.displayName || "Teacher";
  const resolvedEmail = userProfile?.email || user?.email || "";
  const roleLabel = formatRoleLabel(role);
  const effectivePendingCount = Math.max(
    pendingSyncCount,
    hasPendingProfileSync ? 1 : 0
  );

  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isSyncModalVisible, setIsSyncModalVisible] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [dailySummaryEnabled, setDailySummaryEnabled] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isIos = Platform.OS === "ios";
  const useGlass = supportsLiquidGlass();

  useEffect(() => {
    let cancelled = false;
    if (!user?.uid) {
      return;
    }

    void loadTeacherPreferences(user.uid).then((prefs) => {
      if (cancelled) {
        return;
      }
      setRemindersEnabled(prefs.remindersEnabled);
      setDailySummaryEnabled(prefs.dailySummaryEnabled);
    });

    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const updatePreferences = (
    nextReminders: boolean,
    nextDailySummary: boolean
  ) => {
    setRemindersEnabled(nextReminders);
    setDailySummaryEnabled(nextDailySummary);
    if (user?.uid) {
      void saveTeacherPreferences(user.uid, {
        remindersEnabled: nextReminders,
        dailySummaryEnabled: nextDailySummary,
      });
    }
  };

  const handleToggleReminders = (value: boolean) => {
    updatePreferences(value, dailySummaryEnabled);
  };

  const handleToggleDailySummary = (value: boolean) => {
    updatePreferences(remindersEnabled, value);
  };

  const handleOpenEditProfile = () => {
    setFeedback(null);
    router.push("/profile/editprofile" as Href);
  };

  const handlePasswordReset = async () => {
    setFeedback(null);
    if (!user?.email) {
      setFeedback({
        type: "error",
        text: "No email address is associated with this account.",
      });
      return;
    }

    if (!isOnline) {
      const reachable = await checkInternetReachability();
      if (!reachable) {
        setFeedback({
          type: "error",
          text: "Internet connection is required to send a password reset email.",
        });
        return;
      }
    }

    setIsResettingPassword(true);
    try {
      await resetPassword(user.email);
      setFeedback({
        type: "success",
        text: `Password reset email sent to ${user.email}.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: getFirebaseAuthErrorMessage(error),
      });
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleSignOut = async () => {
    setFeedback(null);
    setIsSigningOut(true);
    try {
      await signOut();
    } catch (error) {
      setFeedback({
        type: "error",
        text: getFirebaseAuthErrorMessage(error),
      });
      setIsSigningOut(false);
    }
  };

  const confirmSignOut = () => {
    const message =
      effectivePendingCount > 0
        ? `You have ${effectivePendingCount} offline change${
            effectivePendingCount === 1 ? "" : "s"
          } waiting to sync. Your queued offline updates will remain safely stored for this account until you sign back in.`
        : "Are you sure you want to sign out of your account?";

    if (Platform.OS === "web") {
      if (globalThis.confirm?.(message) ?? true) {
        void handleSignOut();
      }
      return;
    }

    Alert.alert("Sign Out", message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: () => {
          void handleSignOut();
        },
      },
    ]);
  };

  const handleResetPreferences = () => {
    updatePreferences(true, true);
    setFeedback({
      type: "success",
      text: "Settings preferences restored to default.",
    });
  };

  const handleSyncNow = async () => {
    setFeedback(null);
    const reachable = await checkInternetReachability();
    if (!reachable) {
      setFeedback({
        type: "error",
        text: "You are still offline. Pending changes remain saved on this device.",
      });
      return;
    }

    const result = await syncNow(true);
    setFeedback({
      type:
        result.failedCount > 0 || result.conflictCount > 0
          ? "error"
          : "success",
      text:
        result.syncedCount > 0
          ? `Synced ${result.syncedCount} pending ${
              result.syncedCount === 1 ? "item" : "items"
            }.`
          : result.conflictCount > 0 || result.failedCount > 0
            ? "Some offline updates need review in Offline Sync & Cache."
            : "All offline data is already up to date.",
    });
  };

  const handleClearSyncedCache = async () => {
    setFeedback(null);
    setIsClearingCache(true);
    try {
      await clearOfflineCache();
      setFeedback({
        type: "success",
        text: "Synced cache cleared. Any queued offline updates & unsaved drafts were preserved.",
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: getFirebaseAuthErrorMessage(error),
      });
    } finally {
      setIsClearingCache(false);
    }
  };

  const confirmClearCache = () => {
    const message =
      "This removes downloaded classes, students, and synced attendance snapshots from local storage. Queued offline updates and unsaved drafts are never deleted.";

    if (Platform.OS === "web") {
      if (globalThis.confirm?.(message) ?? true) {
        void handleClearSyncedCache();
      }
      return;
    }

    Alert.alert("Clear Synced Cache?", message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear Cache",
        style: "destructive",
        onPress: () => {
          void handleClearSyncedCache();
        },
      },
    ]);
  };

  const settingsMenuActions: NativeMenuActionItem[] = [
    {
      id: "edit-profile",
      title: "Edit Profile",
      sfSymbol: "person.crop.circle",
      ionicon: "person-outline",
      onPress: handleOpenEditProfile,
    },
    {
      id: "offline-sync-section",
      title: "Offline & Sync",
      displayInline: true,
      subactions: [
        {
          id: "open-sync-center",
          title: "Open Offline Sync Center",
          sfSymbol: "arrow.triangle.2.circlepath",
          ionicon: "sync-outline",
          onPress: () => setIsSyncModalVisible(true),
        },
        {
          id: "sync-pending-changes",
          title: "Sync Pending Changes",
          sfSymbol: "icloud.and.arrow.up",
          ionicon: "cloud-upload-outline",
          disabled: isSyncing || effectivePendingCount === 0,
          onPress: () => {
            void handleSyncNow();
          },
        },
        {
          id: "clear-synced-cache",
          title: "Clear Synced Cache",
          sfSymbol: "trash",
          ionicon: "trash-outline",
          destructive: true,
          disabled: isClearingCache,
          onPress: confirmClearCache,
        },
      ],
    },
    {
      id: "preferences-section",
      title: "Notifications",
      displayInline: true,
      subactions: [
        {
          id: "toggle-reminders",
          title: "Class Reminders",
          sfSymbol: "bell",
          ionicon: "notifications-outline",
          checked: remindersEnabled,
          onPress: () => handleToggleReminders(!remindersEnabled),
        },
        {
          id: "toggle-daily-summary",
          title: "Daily Attendance Summary",
          sfSymbol: "doc.text",
          ionicon: "document-text-outline",
          checked: dailySummaryEnabled,
          onPress: () => handleToggleDailySummary(!dailySummaryEnabled),
        },
        {
          id: "reset-preferences",
          title: "Reset Preferences",
          sfSymbol: "arrow.counterclockwise",
          ionicon: "refresh-outline",
          disabled: remindersEnabled && dailySummaryEnabled,
          onPress: handleResetPreferences,
        },
      ],
    },
    {
      id: "security-section",
      title: "Account",
      displayInline: true,
      subactions: [
        {
          id: "send-password-reset",
          title: "Send Password Reset Email",
          sfSymbol: "key",
          ionicon: "key-outline",
          disabled: isResettingPassword || !user?.email,
          onPress: () => {
            void handlePasswordReset();
          },
        },
        {
          id: "sign-out",
          title: "Sign Out",
          sfSymbol: "rectangle.portrait.and.arrow.right",
          ionicon: "log-out-outline",
          destructive: true,
          disabled: isSigningOut,
          onPress: confirmSignOut,
        },
      ],
    },
  ];

  const scrollView = (
    <ScrollView
      style={[styles.scrollView, isIos && styles.scrollViewIos]}
      contentContainerStyle={[
        styles.contentContainer,
        isIos && styles.contentContainerIos,
      ]}
      contentInsetAdjustmentBehavior="automatic"
      alwaysBounceVertical={isIos}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
        {/* Header (Android & Web; iOS uses native Large Title Liquid Glass header) */}
        {!isIos && (
          <View style={styles.pageHeader}>
            <Text style={styles.pageTitle}>Profile</Text>
            <View style={styles.roleBadge}>
              <Text style={styles.roleBadgeText}>{roleLabel} Portal</Text>
            </View>
          </View>
        )}

        {/* Feedback Banner */}
        {feedback && (
          <View
            style={[
              styles.feedbackBanner,
              feedback.type === "success"
                ? styles.feedbackSuccess
                : styles.feedbackError,
            ]}
          >
            <Ionicons
              name={
                feedback.type === "success"
                  ? "checkmark-circle"
                  : "alert-circle"
              }
              size={18}
              color={feedback.type === "success" ? "#047857" : "#B91C1C"}
            />
            <Text
              style={[
                styles.feedbackText,
                feedback.type === "success"
                  ? styles.feedbackTextSuccess
                  : styles.feedbackTextError,
              ]}
            >
              {feedback.text}
            </Text>
          </View>
        )}

        {/* Connection & Offline Sync Status Banner */}
        <SyncStatusBanner showWhenSynced style={styles.syncBanner} />

        {/* Profile Hero Card */}
        <View style={styles.heroCard}>
          <UserAvatar
            size={80}
            borderWidth={2.5}
            borderColor="#C7D2FE"
            nameOverride={resolvedName}
            style={styles.heroAvatar}
          />

          <Text style={styles.profileName}>{resolvedName}</Text>
          <Text style={styles.profileEmail}>
            {resolvedEmail || "No email set"}
          </Text>

          <LiquidGlassGroup spacing={10} style={styles.heroBadgesRow}>
            <LiquidGlassSurface
              glassEffectStyle="regular"
              tintColor="#EEF2FF"
              style={styles.heroRolePillBase}
              fallbackStyle={styles.heroRolePillFallback}
            >
              <Ionicons
                name={
                  role === "admin"
                    ? "shield-checkmark-outline"
                    : "school-outline"
                }
                size={14}
                color="#4F46E5"
              />
              <Text style={styles.heroRoleText}>{roleLabel}</Text>
            </LiquidGlassSurface>

            <Pressable
              style={({ pressed }) => [
                pressed && styles.editProfilePillPressed,
              ]}
              onPress={handleOpenEditProfile}
            >
              <LiquidGlassSurface
                glassEffectStyle="regular"
                isInteractive
                style={styles.editProfilePillBase}
                fallbackStyle={styles.editProfilePillFallback}
              >
                <Ionicons name="create-outline" size={14} color="#334155" />
                <Text style={styles.editProfileText}>Edit Profile</Text>
              </LiquidGlassSurface>
            </Pressable>
          </LiquidGlassGroup>
        </View>

        {/* Account Details Card */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionLabel}>ACCOUNT INFORMATION</Text>

          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="mail-outline" size={18} color="#64748B" />
              <Text style={styles.rowLabel}>Email</Text>
            </View>
            <Text style={styles.rowValue} numberOfLines={1}>
              {resolvedEmail || "—"}
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="person-circle-outline" size={18} color="#64748B" />
              <Text style={styles.rowLabel}>Role</Text>
            </View>
            <Text style={styles.rowValueHighlight}>{roleLabel}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="finger-print-outline" size={18} color="#64748B" />
              <Text style={styles.rowLabel}>Account ID</Text>
            </View>
            <Text style={styles.rowValue}>
              {user?.uid ? `${user.uid.slice(0, 10)}...` : "—"}
            </Text>
          </View>
        </View>

        {/* Preferences & Security Card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionLabel, styles.sectionLabelInRow]}>
              PREFERENCES & SECURITY
            </Text>
            <NativeMoreMenu
              title="Settings"
              accessibilityLabel="Settings options"
              actions={settingsMenuActions}
              size={32}
            />
          </View>

          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons
                name="notifications-outline"
                size={18}
                color="#64748B"
              />
              <Text style={styles.rowLabel}>Class Reminders</Text>
            </View>
            <Switch
              value={remindersEnabled}
              onValueChange={handleToggleReminders}
              trackColor={{ false: "#CBD5E1", true: "#A5B4FC" }}
              thumbColor={remindersEnabled ? "#4F46E5" : "#F8FAFC"}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons
                name="document-text-outline"
                size={18}
                color="#64748B"
              />
              <Text style={styles.rowLabel}>Daily Attendance Summary</Text>
            </View>
            <Switch
              value={dailySummaryEnabled}
              onValueChange={handleToggleDailySummary}
              trackColor={{ false: "#CBD5E1", true: "#A5B4FC" }}
              thumbColor={dailySummaryEnabled ? "#4F46E5" : "#F8FAFC"}
            />
          </View>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [
              styles.actionRow,
              pressed && styles.actionRowPressed,
            ]}
            onPress={() => setIsSyncModalVisible(true)}
          >
            <View style={styles.rowLeft}>
              <Ionicons
                name={
                  conflictCount > 0
                    ? "warning-outline"
                    : effectivePendingCount > 0
                      ? "cloud-upload-outline"
                      : "sync-outline"
                }
                size={18}
                color={
                  conflictCount > 0
                    ? "#B91C1C"
                    : effectivePendingCount > 0
                      ? "#B45309"
                      : "#4F46E5"
                }
              />
              <View>
                <Text style={styles.actionRowText}>Offline Sync & Cache</Text>
                <Text style={styles.actionSubtext}>
                  {conflictCount > 0
                    ? `${conflictCount} conflict${
                        conflictCount === 1 ? "" : "s"
                      } need attention`
                    : effectivePendingCount > 0
                      ? `${effectivePendingCount} queued update${
                          effectivePendingCount === 1 ? "" : "s"
                        }`
                      : `Last synced: ${formatRelativeSyncTime(lastSyncedAt)}`}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [
              styles.actionRow,
              pressed && styles.actionRowPressed,
            ]}
            onPress={handlePasswordReset}
            disabled={isResettingPassword}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="key-outline" size={18} color="#4F46E5" />
              <Text style={styles.actionRowText}>Send Password Reset Email</Text>
            </View>
            {isResettingPassword ? (
              <ActivityIndicator size="small" color="#4F46E5" />
            ) : (
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            )}
          </Pressable>
        </View>

        {/* Sign Out Button */}
        <Pressable
          style={({ pressed }) => [
            styles.signOutButton,
            pressed && styles.signOutButtonPressed,
            isSigningOut && styles.signOutButtonDisabled,
          ]}
          onPress={confirmSignOut}
          disabled={isSigningOut}
        >
          {isSigningOut ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <View style={styles.signOutRow}>
              <Ionicons name="log-out-outline" size={19} color="#FFFFFF" />
              <Text style={styles.signOutText}>Sign Out</Text>
            </View>
          )}
        </Pressable>

        <Text style={styles.versionText}>Student Attendance App · v1.0.0</Text>
      </ScrollView>
  );

  if (isIos) {
    return (
      <>
        <Stack.Header
          transparent
          blurEffect={!useGlass ? "systemChromeMaterial" : undefined}
          style={{ color: "#4F46E5", shadowColor: "transparent" }}
          largeStyle={{
            backgroundColor: "transparent",
            shadowColor: "transparent",
          }}
        />
        <Stack.Title
          large
          style={{ color: "#0F172A" }}
          largeStyle={{ color: "#0F172A" }}
        >
          Profile
        </Stack.Title>
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon="square.and.pencil"
            accessibilityLabel="Edit Profile"
            onPress={handleOpenEditProfile}
          />
        </Stack.Toolbar>
        <StatusBar style="dark" />
        {scrollView}
        <SyncQueueModal
          visible={isSyncModalVisible}
          onClose={() => setIsSyncModalVisible(false)}
        />
      </>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" />
      {scrollView}
      <SyncQueueModal
        visible={isSyncModalVisible}
        onClose={() => setIsSyncModalVisible(false)}
      />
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
    paddingTop: 16,
    paddingBottom: 36,
  },
  contentContainerIos: {
    paddingTop: 8,
  },
  pageHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.5,
  },
  roleBadge: {
    backgroundColor: "#EEF2FF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E0E7FF",
  },
  roleBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4F46E5",
  },
  feedbackBanner: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    marginBottom: 16,
    gap: 8,
  },
  feedbackSuccess: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  feedbackError: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
  },
  feedbackTextSuccess: {
    color: "#047857",
  },
  feedbackTextError: {
    color: "#B91C1C",
  },
  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 16,
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: "0 4px 14px rgba(15,23,42,0.06)",
      },
    }),
  },
  heroAvatar: {
    marginBottom: 12,
  },
  profileName: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
    textAlign: "center",
  },
  profileEmail: {
    fontSize: 14,
    color: "#64748B",
    marginBottom: 14,
    textAlign: "center",
  },
  heroBadgesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  heroRolePillBase: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  heroRolePillFallback: {
    backgroundColor: "#EEF2FF",
  },
  heroRoleText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4F46E5",
  },
  editProfilePillBase: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  editProfilePillFallback: {
    backgroundColor: "#F1F5F9",
  },
  editProfilePillPressed: {
    opacity: 0.85,
  },
  editProfileText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 16,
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
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 12,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  sectionLabelInRow: {
    marginBottom: 0,
  },
  rowItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    gap: 12,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: "#334155",
  },
  rowValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
    flexShrink: 1,
    textAlign: "right",
  },
  rowValueHighlight: {
    fontSize: 14,
    fontWeight: "700",
    color: "#4F46E5",
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  actionRowPressed: {
    opacity: 0.7,
  },
  actionRowText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#4F46E5",
  },
  actionSubtext: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748B",
    marginTop: 1,
  },
  syncBanner: {
    marginBottom: 14,
  },
  signOutButton: {
    backgroundColor: "#EF4444",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
    ...Platform.select({
      ios: {
        shadowColor: "#EF4444",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: "0 4px 12px rgba(239, 68, 68, 0.25)",
      },
    }),
  },
  signOutButtonPressed: {
    backgroundColor: "#DC2626",
    transform: [{ scale: 0.99 }],
  },
  signOutButtonDisabled: {
    opacity: 0.7,
  },
  signOutRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  signOutText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  versionText: {
    fontSize: 12,
    color: "#94A3B8",
    textAlign: "center",
    marginTop: 18,
  },
});
