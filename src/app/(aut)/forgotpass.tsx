import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { Ionicons } from "@expo/vector-icons";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  LiquidGlassGroup,
  LiquidGlassSurface,
} from "@/components/LiquidGlassSurface";
import {
  OfflineNoticeBanner,
  checkOnlineBeforeAction,
} from "@/components/OfflineNoticeBanner";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { useAuth } from "@/context/auth-context";
import { getFirebaseAuthErrorMessage } from "@/lib/authErrors";

export default function ForgotPasswordScreen() {
  const { resetPassword, isOnline } = useAuth();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleResetRequest = async () => {
    setErrorMessage(null);

    if (!email.trim()) {
      setErrorMessage("Please enter your registered email address.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    const offlineError = await checkOnlineBeforeAction(
      isOnline,
      "Internet connection is required to send a password reset email."
    );
    if (offlineError) {
      setErrorMessage(offlineError);
      return;
    }

    setIsLoading(true);
    try {
      await resetPassword(email);
      setIsSubmitted(true);
    } catch (error) {
      setErrorMessage(getFirebaseAuthErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    setErrorMessage(null);
    const offlineError = await checkOnlineBeforeAction(
      isOnline,
      "Internet connection is required to send a password reset email."
    );
    if (offlineError) {
      Alert.alert("Offline", offlineError);
      return;
    }

    setIsLoading(true);
    try {
      await resetPassword(email);
      Alert.alert(
        "Recovery Email Sent",
        "A new password reset link has been sent to your email address."
      );
    } catch (error) {
      Alert.alert("Unable to Resend", getFirebaseAuthErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const navigateToLogin = () => {
    router.push("/login");
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardAvoid}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.contentContainer}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top Bar with Back Button */}
          <LiquidGlassGroup spacing={12} style={styles.topBar}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.push("/login"))}
              style={({ pressed }) => [
                pressed && styles.backButtonPressed,
              ]}
              hitSlop={8}
            >
              <LiquidGlassSurface
                glassEffectStyle="regular"
                isInteractive
                style={styles.backButton}
                fallbackStyle={styles.backButtonFallback}
              >
                <PlatformSymbol
                  sf="chevron.left"
                  ionicon="chevron-back"
                  size={20}
                  color="#334155"
                />
              </LiquidGlassSurface>
            </Pressable>
            <LiquidGlassSurface
              glassEffectStyle="regular"
              tintColor="#EEF2FF"
              style={styles.badgeContainer}
              fallbackStyle={styles.badgeContainerFallback}
            >
              <Text style={styles.badgeText}>Account Recovery</Text>
            </LiquidGlassSurface>
          </LiquidGlassGroup>

          {!isSubmitted ? (
            <>
              {/* Header Title Section */}
              <View style={styles.header}>
                <LiquidGlassSurface
                  glassEffectStyle="regular"
                  tintColor="#EEF2FF"
                  style={styles.logoCircle}
                  fallbackStyle={styles.logoCircleFallback}
                >
                  <PlatformSymbol
                    sf="key.fill"
                    ionicon="key"
                    size={30}
                    color="#4F46E5"
                  />
                </LiquidGlassSurface>
                <Text style={styles.title}>Forgot Password?</Text>
                <Text style={styles.subtitle}>
                  Enter your registered email address to receive a secure password reset link.
                </Text>
              </View>

              {/* Offline Notice */}
              <OfflineNoticeBanner
                visible={!isOnline}
                message="You are offline. Sending a password reset link requires an active internet connection."
              />

              {/* Error Banner */}
              {errorMessage && (
                <View style={styles.errorBanner}>
                  <PlatformSymbol
                    sf="exclamationmark.triangle.fill"
                    ionicon="warning"
                    size={17}
                    color="#B91C1C"
                  />
                  <Text style={styles.errorMessage}>{errorMessage}</Text>
                </View>
              )}

              {/* Form Card */}
              <View style={styles.formCard}>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Email Address</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. teacher@school.edu"
                    placeholderTextColor="#94A3B8"
                    value={email}
                    onChangeText={(text) => {
                      setEmail(text);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                  />
                </View>

                {/* Helpful Instruction Tip */}
                <View style={styles.infoTipBox}>
                  <Ionicons
                    name="information-circle"
                    size={16}
                    color="#4F46E5"
                  />
                  <Text style={styles.infoTipText}>
                    Password reset instructions will be sent to registered teacher or admin accounts and expire after a short period.
                  </Text>
                </View>

                {/* Submit Button */}
                <Pressable
                  style={({ pressed }) => [
                    styles.submitButton,
                    pressed && styles.submitButtonPressed,
                    isLoading && styles.submitButtonDisabled,
                  ]}
                  onPress={handleResetRequest}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator color="#FFFFFF" size="small" />
                      <Text style={styles.submitButtonText}>Sending Link...</Text>
                    </View>
                  ) : (
                    <Text style={styles.submitButtonText}>Send Reset Link</Text>
                  )}
                </Pressable>
              </View>
            </>
          ) : (
            /* Success Card State */
            <View style={styles.successCard}>
              <LiquidGlassSurface
                glassEffectStyle="regular"
                tintColor="#ECFDF5"
                style={styles.successIconCircle}
                fallbackStyle={styles.successIconCircleFallback}
              >
                <PlatformSymbol
                  sf="envelope.badge.fill"
                  ionicon="mail"
                  size={32}
                  color="#059669"
                />
              </LiquidGlassSurface>
              <Text style={styles.successTitle}>Check Your Email</Text>
              <Text style={styles.successSubtitle}>
                We&apos;ve sent recovery instructions to:
              </Text>
              <View style={styles.emailHighlightBadge}>
                <Text style={styles.emailHighlightText}>{email.trim()}</Text>
              </View>
              <Text style={styles.successNotice}>
                Please check your inbox (and spam or junk folder) for a message from the Teacher Attendance Portal. Follow the link to create a new password.
              </Text>

              <Pressable
                style={({ pressed }) => [
                  styles.submitButton,
                  styles.fullWidth,
                  pressed && styles.submitButtonPressed,
                ]}
                onPress={navigateToLogin}
              >
                <Text style={styles.submitButtonText}>Return to Login</Text>
              </Pressable>

              <Pressable
                style={styles.resendButton}
                onPress={handleResend}
                disabled={isLoading}
                hitSlop={8}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color="#4F46E5" />
                ) : (
                  <Text style={styles.resendButtonText}>
                    Didn&apos;t receive an email?{" "}
                    <Text style={styles.resendHighlight}>Resend</Text>
                  </Text>
                )}
              </Pressable>
            </View>
          )}

          {/* Footer Navigation */}
          <View style={styles.footerContainer}>
            <Text style={styles.footerText}>Remembered your credentials? </Text>
            <Pressable onPress={navigateToLogin} hitSlop={8}>
              <Text style={styles.loginLink}>Sign In</Text>
            </Pressable>
          </View>
        </ScrollView>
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
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  backButtonFallback: {
    backgroundColor: "#FFFFFF",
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
    opacity: 0.8,
    transform: [{ scale: 0.96 }],
  },
  badgeContainer: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  badgeContainerFallback: {
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#E0E7FF",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4F46E5",
    letterSpacing: 0.3,
  },
  header: {
    alignItems: "center",
    marginBottom: 24,
  },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  logoCircleFallback: {
    backgroundColor: "#EEF2FF",
    borderWidth: 1.5,
    borderColor: "#C7D2FE",
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 320,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
    marginBottom: 16,
    gap: 8,
  },
  errorMessage: {
    flex: 1,
    fontSize: 13,
    color: "#B91C1C",
    fontWeight: "500",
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
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 6,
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
  infoTipBox: {
    flexDirection: "row",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
    gap: 8,
    alignItems: "flex-start",
  },
  infoTipText: {
    flex: 1,
    fontSize: 12,
    color: "#475569",
    lineHeight: 17,
  },
  submitButton: {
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
  submitButtonPressed: {
    backgroundColor: "#4338CA",
    transform: [{ scale: 0.99 }],
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  successCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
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
  successIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  successIconCircleFallback: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1.5,
    borderColor: "#A7F3D0",
  },
  successTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 6,
  },
  successSubtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
  },
  emailHighlightBadge: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 8,
    marginBottom: 14,
  },
  emailHighlightText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  successNotice: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 24,
    paddingHorizontal: 8,
  },
  fullWidth: {
    width: "100%",
  },
  resendButton: {
    marginTop: 16,
    paddingVertical: 8,
  },
  resendButtonText: {
    fontSize: 13,
    color: "#64748B",
  },
  resendHighlight: {
    fontWeight: "700",
    color: "#4F46E5",
  },
  footerContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 28,
  },
  footerText: {
    fontSize: 14,
    color: "#64748B",
  },
  loginLink: {
    fontSize: 14,
    fontWeight: "700",
    color: "#4F46E5",
  },
});
