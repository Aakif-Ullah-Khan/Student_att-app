import React, { useState } from "react";
import {
  ActivityIndicator,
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
import { router, type Href } from "expo-router";
import { UserAvatar } from "@/components/UserAvatar";
import { formatRoleLabel, useAuth } from "@/context/auth-context";
import { getFirebaseAuthErrorMessage } from "@/lib/authErrors";

export default function ProfileScreen() {
  const { user, userProfile, displayName, role, resetPassword, signOut } =
    useAuth();

  const resolvedName =
    userProfile?.name || displayName || user?.displayName || "Teacher";
  const resolvedEmail = userProfile?.email || user?.email || "";
  const roleLabel = formatRoleLabel(role);

  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [dailySummaryEnabled, setDailySummaryEnabled] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Profile</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleBadgeText}>{roleLabel} Portal</Text>
          </View>
        </View>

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

          <View style={styles.heroBadgesRow}>
            <View style={styles.heroRolePill}>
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
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.editProfilePill,
                pressed && styles.editProfilePillPressed,
              ]}
              onPress={handleOpenEditProfile}
            >
              <Ionicons name="create-outline" size={14} color="#334155" />
              <Text style={styles.editProfileText}>Edit Profile</Text>
            </Pressable>
          </View>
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
          <Text style={styles.sectionLabel}>PREFERENCES & SECURITY</Text>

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
              onValueChange={setRemindersEnabled}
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
              onValueChange={setDailySummaryEnabled}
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
          onPress={handleSignOut}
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
    paddingBottom: 36,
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
  heroRolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#EEF2FF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  heroRoleText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4F46E5",
  },
  editProfilePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  editProfilePillPressed: {
    backgroundColor: "#E2E8F0",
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
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.8,
    marginBottom: 10,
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
