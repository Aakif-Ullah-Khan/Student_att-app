import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import { Stack, router, type Href } from "expo-router";
import {
  LiquidGlassSurface,
  supportsLiquidGlass,
} from "@/components/LiquidGlassSurface";
import { UserAvatar } from "@/components/UserAvatar";
import { formatRoleLabel, useAuth } from "@/context/auth-context";
import { getFirebaseAuthErrorMessage } from "@/lib/authErrors";

export default function EditProfileScreen() {
  const {
    user,
    userProfile,
    displayName,
    role,
    isOnline,
    hasPendingProfileSync,
    updateDisplayName,
    refreshUserProfile,
  } = useAuth();

  const initialName =
    userProfile?.name || displayName || user?.displayName || "";
  const accountEmail = userProfile?.email || user?.email || "";
  const roleLabel = formatRoleLabel(role);

  const [name, setName] = useState(initialName);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const hasEditedRef = useRef(false);

  useEffect(() => {
    let isMounted = true;

    refreshUserProfile()
      .then((profile) => {
        if (!isMounted || !profile || hasEditedRef.current) {
          return;
        }
        setName(profile.name);
      })
      .catch(() => {
        // Keep currently cached context values if offline
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingProfile(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [refreshUserProfile]);

  const hasChanges = name.trim() !== initialName.trim();

  const handleNameChange = (text: string) => {
    hasEditedRef.current = true;
    setName(text);
    if (feedback) {
      setFeedback(null);
    }
  };

  const handleSave = async () => {
    setFeedback(null);

    if (!name.trim()) {
      setFeedback({ type: "error", text: "Teacher name is required." });
      return;
    }

    setIsSaving(true);
    try {
      const result = await updateDisplayName(name);
      hasEditedRef.current = false;
      setFeedback({
        type: "success",
        text: result.queuedOffline
          ? "Updated locally. Will sync automatically when back online."
          : "Your name has been updated in Firestore.",
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: getFirebaseAuthErrorMessage(error),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/profile" as Href);
    }
  };

  const isIos = Platform.OS === "ios";
  const useGlass = supportsLiquidGlass();

  const scrollView = (
    <ScrollView
      style={[styles.scrollView, isIos && styles.scrollViewIos]}
      contentContainerStyle={[
        styles.contentContainer,
        isIos && styles.contentContainerIos,
      ]}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets={isIos}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
          {/* Top Navigation Header (Android & Web; iOS uses native Liquid Glass Stack.Header) */}
          {!isIos && (
            <View style={styles.topBar}>
              <Pressable
                onPress={handleBack}
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && styles.backButtonPressed,
                ]}
                hitSlop={8}
                accessibilityLabel="Go back"
              >
                <Ionicons name="chevron-back" size={22} color="#334155" />
              </Pressable>
              <Text style={styles.topBarTitle}>Edit Profile</Text>
              <View style={styles.topBarSpacer}>
                {isLoadingProfile && (
                  <ActivityIndicator size="small" color="#4F46E5" />
                )}
              </View>
            </View>
          )}

          {/* Avatar Preview Card */}
          <View style={styles.previewCard}>
            <UserAvatar
              size={76}
              borderWidth={2.5}
              borderColor="#C7D2FE"
              nameOverride={name || "Teacher"}
              style={styles.previewAvatar}
            />
            <Text style={styles.previewName}>{name.trim() || "Teacher"}</Text>
            <View style={styles.previewMetaRow}>
              <LiquidGlassSurface
                glassEffectStyle="regular"
                tintColor="#EEF2FF"
                style={styles.rolePill}
                fallbackStyle={styles.rolePillFallback}
              >
                <Ionicons
                  name={
                    role === "admin"
                      ? "shield-checkmark-outline"
                      : "school-outline"
                  }
                  size={13}
                  color="#4F46E5"
                />
                <Text style={styles.rolePillText}>{roleLabel}</Text>
              </LiquidGlassSurface>
              {accountEmail ? (
                <Text style={styles.previewEmail} numberOfLines={1}>
                  {accountEmail}
                </Text>
              ) : null}
            </View>
          </View>

          {(hasPendingProfileSync || !isOnline) && (
            <View style={styles.offlineSyncBanner}>
              <Ionicons
                name={
                  hasPendingProfileSync
                    ? "cloud-upload-outline"
                    : "cloud-offline-outline"
                }
                size={16}
                color="#B45309"
              />
              <Text style={styles.offlineSyncText}>
                {hasPendingProfileSync
                  ? "Profile name update saved locally and queued for sync."
                  : "You are offline. Saving updates locally until internet returns."}
              </Text>
            </View>
          )}

          {/* Status Feedback Banner */}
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

          {/* Editable Form Card */}
          <View style={styles.formCard}>
            <Text style={styles.sectionLabel}>PROFILE DETAILS</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>
                Teacher Name <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Enter your full name"
                placeholderTextColor="#94A3B8"
                value={name}
                onChangeText={handleNameChange}
                autoCapitalize="words"
                returnKeyType="done"
              />
            </View>

            {/* Read-only Email Reference */}
            <View style={styles.readonlyBox}>
              <View style={styles.readonlyHeader}>
                <Ionicons name="lock-closed-outline" size={14} color="#64748B" />
                <Text style={styles.readonlyTitle}>Account Email (Read-Only)</Text>
              </View>
              <Text style={styles.readonlyValue}>
                {accountEmail || "No email associated"}
              </Text>
            </View>

            {/* Action Buttons */}
            <View style={styles.actionsRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.cancelButton,
                  pressed && styles.cancelButtonPressed,
                ]}
                onPress={handleBack}
                disabled={isSaving}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.saveButton,
                  pressed && styles.saveButtonPressed,
                  (isSaving || !hasChanges) && styles.saveButtonDisabled,
                ]}
                onPress={handleSave}
                disabled={isSaving || !hasChanges}
              >
                {isSaving ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color="#FFFFFF" size="small" />
                    <Text style={styles.saveButtonText}>Saving...</Text>
                  </View>
                ) : (
              <Text style={styles.saveButtonText}>Save Changes</Text>
            )}
          </Pressable>
        </View>
      </View>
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
        <Stack.Title>Edit Profile</Stack.Title>
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            variant="prominent"
            tintColor="#4F46E5"
            disabled={isSaving || !hasChanges}
            onPress={handleSave}
          >
            {isSaving ? "Saving..." : "Save"}
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
        <StatusBar style="dark" />
        {scrollView}
      </>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.keyboardAvoid}>
        {scrollView}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  keyboardAvoid: {
    flex: 1,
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
    paddingBottom: 40,
  },
  contentContainerIos: {
    paddingTop: 10,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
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
  topBarTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },
  topBarSpacer: {
    width: 40,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  previewCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 20,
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
  previewAvatar: {
    marginBottom: 10,
  },
  previewName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 6,
    textAlign: "center",
  },
  previewMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
  },
  rolePillFallback: {
    backgroundColor: "#EEF2FF",
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4F46E5",
  },
  previewEmail: {
    fontSize: 13,
    color: "#64748B",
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
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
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
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 6,
  },
  requiredStar: {
    color: "#EF4444",
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: "#0F172A",
  },
  readonlyBox: {
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 20,
  },
  readonlyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  readonlyTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  readonlyValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
  },
  actionsRow: {
    flexDirection: "row",
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButtonPressed: {
    backgroundColor: "#E2E8F0",
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#475569",
  },
  saveButton: {
    flex: 2,
    backgroundColor: "#4F46E5",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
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
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  offlineSyncBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
  },
  offlineSyncText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: "#92400E",
  },
});
