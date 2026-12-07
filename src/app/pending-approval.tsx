import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { LiquidGlassSurface } from "@/components/LiquidGlassSurface";
import {
  OfflineNoticeBanner,
  checkOnlineBeforeAction,
} from "@/components/OfflineNoticeBanner";
import { UserAvatar } from "@/components/UserAvatar";
import { useAuth } from "@/context/auth-context";
import { getFirebaseAuthErrorMessage } from "@/lib/authErrors";

export default function PendingApprovalScreen() {
  const {
    user,
    userProfile,
    displayName,
    approvalStatus,
    isActive,
    isOnline,
    refreshUserProfile,
    signOut,
  } = useAuth();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const resolvedName =
    userProfile?.name || displayName || user?.displayName || "Teacher";
  const resolvedEmail = userProfile?.email || user?.email || "";
  const rejectionReason = userProfile?.rejectionReason?.trim() || "";

  const isRejected = approvalStatus === "rejected";
  const isSuspended = approvalStatus === "approved" && !isActive;

  const badgeText = isRejected
    ? "Registration Declined"
    : isSuspended
      ? "Account Suspended"
      : "Pending Admin Approval";

  const titleText = isRejected
    ? "Account Not Approved"
    : isSuspended
      ? "Account Temporarily Disabled"
      : "Waiting for Verification";

  const bodyText = isRejected
    ? "Your teacher registration was declined by the administrator. Please contact your school admin for assistance."
    : isSuspended
      ? "Your teacher account is currently suspended by the administrator. You cannot view classes or record attendance until reactivated."
      : "Your teacher account has been created with no classes assigned yet. Once an administrator approves your account and assigns your classes, your portal will unlock automatically.";

  const handleRefreshStatus = async () => {
    setStatusMessage(null);
    const offlineError = await checkOnlineBeforeAction(
      isOnline,
      "You appear to be offline. Connect to the internet to check your latest admin approval status."
    );
    if (offlineError) {
      setStatusMessage(offlineError);
      return;
    }

    setIsRefreshing(true);
    try {
      const updated = await refreshUserProfile();
      if (!updated) {
        setStatusMessage(
          "Your profile record is still waiting for setup. Please check again shortly."
        );
      } else if (updated.approvalStatus === "rejected") {
        setStatusMessage("Account status: Declined by administrator.");
      } else if (updated.approvalStatus === "approved" && !updated.isActive) {
        setStatusMessage("Account status: Currently suspended.");
      } else if (updated.approvalStatus !== "approved" || !updated.isActive) {
        setStatusMessage(
          "Still pending admin approval. Please wait for your administrator."
        );
      }
    } catch (error) {
      setStatusMessage(getFirebaseAuthErrorMessage(error));
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <LiquidGlassSurface
            glassEffectStyle="regular"
            tintColor={isRejected || isSuspended ? "#FEF2F2" : "#FFFBEB"}
            style={styles.statusPill}
            fallbackStyle={
              isRejected || isSuspended
                ? styles.statusPillDanger
                : styles.statusPillPending
            }
          >
            <Ionicons
              name={
                isRejected || isSuspended ? "ban-outline" : "hourglass-outline"
              }
              size={14}
              color={isRejected || isSuspended ? "#B91C1C" : "#B45309"}
            />
            <Text
              style={[
                styles.statusPillText,
                isRejected || isSuspended
                  ? styles.statusPillTextDanger
                  : styles.statusPillTextPending,
              ]}
            >
              {badgeText}
            </Text>
          </LiquidGlassSurface>

          <UserAvatar
            size={76}
            borderWidth={2.5}
            borderColor="#C7D2FE"
            nameOverride={resolvedName}
            style={styles.avatar}
          />

          <Text style={styles.teacherName}>{resolvedName}</Text>
          {resolvedEmail ? (
            <Text style={styles.teacherEmail}>{resolvedEmail}</Text>
          ) : null}

          <View style={styles.divider} />

          <Text style={styles.title}>{titleText}</Text>
          <Text style={styles.description}>{bodyText}</Text>

          {isRejected && rejectionReason ? (
            <View style={styles.reasonBox}>
              <Text style={styles.reasonLabel}>Administrator Note</Text>
              <Text style={styles.reasonText}>{rejectionReason}</Text>
            </View>
          ) : null}

          <View style={styles.checklistBox}>
            <View style={styles.checkRow}>
              <Ionicons name="checkmark-circle" size={18} color="#059669" />
              <Text style={styles.checkText}>Account registered</Text>
            </View>
            <View style={styles.checkRow}>
              <Ionicons
                name={
                  approvalStatus === "approved" && isActive
                    ? "checkmark-circle"
                    : "time-outline"
                }
                size={18}
                color={
                  approvalStatus === "approved" && isActive
                    ? "#059669"
                    : "#D97706"
                }
              />
              <Text style={styles.checkText}>
                Admin verification &amp; account activation
              </Text>
            </View>
            <View style={styles.checkRow}>
              <Ionicons name="school-outline" size={18} color="#64748B" />
              <Text style={styles.checkText}>
                Classes &amp; students assigned by Admin
              </Text>
            </View>
          </View>

          <OfflineNoticeBanner
            visible={!isOnline}
            message="You are offline. Admin approval checks require an active internet connection."
            style={styles.offlineBanner}
          />

          {statusMessage ? (
            <View style={styles.noticeBox}>
              <Ionicons
                name="information-circle-outline"
                size={17}
                color="#4F46E5"
              />
              <Text style={styles.noticeText}>{statusMessage}</Text>
            </View>
          ) : null}

          <Pressable
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.primaryButtonPressed,
              isRefreshing && styles.buttonDisabled,
            ]}
            onPress={handleRefreshStatus}
            disabled={isRefreshing || isSigningOut}
          >
            {isRefreshing ? (
              <View style={styles.buttonRow}>
                <ActivityIndicator color="#FFFFFF" size="small" />
                <Text style={styles.primaryButtonText}>Checking...</Text>
              </View>
            ) : (
              <View style={styles.buttonRow}>
                <Ionicons name="refresh-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>
                  Check Approval Status
                </Text>
              </View>
            )}
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.secondaryButtonPressed,
              isSigningOut && styles.buttonDisabled,
            ]}
            onPress={handleSignOut}
            disabled={isSigningOut || isRefreshing}
          >
            {isSigningOut ? (
              <ActivityIndicator color="#B91C1C" size="small" />
            ) : (
              <View style={styles.buttonRow}>
                <Ionicons name="log-out-outline" size={18} color="#B91C1C" />
                <Text style={styles.secondaryButtonText}>Sign Out</Text>
              </View>
            )}
          </Pressable>
        </View>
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
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: "0 4px 16px rgba(15,23,42,0.06)",
      },
    }),
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 18,
  },
  statusPillPending: {
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  statusPillDanger: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  statusPillTextPending: {
    color: "#B45309",
  },
  statusPillTextDanger: {
    color: "#B91C1C",
  },
  avatar: {
    marginBottom: 10,
  },
  teacherName: {
    fontSize: 19,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
  },
  teacherEmail: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
    textAlign: "center",
  },
  divider: {
    width: "100%",
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 18,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: "#475569",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 18,
  },
  reasonBox: {
    width: "100%",
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  reasonLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#991B1B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  reasonText: {
    fontSize: 13,
    color: "#B91C1C",
    lineHeight: 18,
  },
  checklistBox: {
    width: "100%",
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10,
    marginBottom: 18,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  checkText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  noticeBox: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    color: "#3730A3",
    fontWeight: "500",
  },
  primaryButton: {
    width: "100%",
    backgroundColor: "#4F46E5",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  primaryButtonPressed: {
    backgroundColor: "#4338CA",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryButton: {
    width: "100%",
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonPressed: {
    backgroundColor: "#FEE2E2",
  },
  secondaryButtonText: {
    color: "#B91C1C",
    fontSize: 15,
    fontWeight: "700",
  },
  buttonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  offlineBanner: {
    width: "100%",
    marginBottom: 14,
  },
});
