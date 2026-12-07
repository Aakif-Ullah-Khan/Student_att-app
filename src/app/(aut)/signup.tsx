import React, { useState } from "react";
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

export default function SignupScreen() {
  const { signUp, appSettings, isOnline } = useAuth();
  const [teacherName, setTeacherName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const signupDisabled = !appSettings.allowSignup;

  const handleSignup = async () => {
    setErrorMessage(null);

    if (signupDisabled) {
      setErrorMessage(
        "Teacher registration is currently closed by the administrator."
      );
      return;
    }

    if (!teacherName.trim() || !email.trim() || !password) {
      setErrorMessage("Please fill in all required fields.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters.");
      return;
    }

    const offlineError = await checkOnlineBeforeAction(
      isOnline,
      "Internet connection is required to create an account."
    );
    if (offlineError) {
      setErrorMessage(offlineError);
      return;
    }

    setIsLoading(true);
    try {
      await signUp(teacherName, email, password);
    } catch (error) {
      setErrorMessage(getFirebaseAuthErrorMessage(error));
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
              <Text style={styles.badgeText}>Teacher Registration</Text>
            </LiquidGlassSurface>
          </LiquidGlassGroup>

          {/* Header Title Section */}
          <View style={styles.header}>
            <LiquidGlassSurface
              glassEffectStyle="regular"
              tintColor="#EEF2FF"
              style={styles.logoCircle}
              fallbackStyle={styles.logoCircleFallback}
            >
              <PlatformSymbol
                sf="person.crop.circle.badge.checkmark"
                ionicon="person-add"
                size={30}
                color="#4F46E5"
              />
            </LiquidGlassSurface>
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>
              Register as a teacher to take attendance and manage your class records
            </Text>
          </View>

          {/* Offline Notice */}
          <OfflineNoticeBanner
            visible={!isOnline}
            message="You are offline. Creating a teacher account requires an active internet connection."
          />

          {/* Disabled Registration Notice */}
          {signupDisabled && (
            <View style={styles.errorBanner}>
              <PlatformSymbol
                sf="lock.fill"
                ionicon="lock-closed"
                size={16}
                color="#B91C1C"
              />
              <Text style={styles.errorMessage}>
                New teacher registration is currently disabled by your school
                administrator.
              </Text>
            </View>
          )}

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

          {/* Form Fields */}
          <View style={styles.formCard}>
            {/* Teacher Name */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>
                Teacher Name <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. John Doe"
                placeholderTextColor="#94A3B8"
                value={teacherName}
                onChangeText={(text) => {
                  setTeacherName(text);
                  if (errorMessage) setErrorMessage(null);
                }}
                autoCapitalize="words"
                returnKeyType="next"
              />
            </View>

            {/* Email Address */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>
                Email Address <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="teacher@school.edu"
                placeholderTextColor="#94A3B8"
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (errorMessage) setErrorMessage(null);
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
              />
            </View>

            {/* Password */}
            <View style={styles.inputGroupLast}>
              <Text style={styles.label}>
                Password <Text style={styles.requiredStar}>*</Text>
              </Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="At least 6 characters"
                  placeholderTextColor="#94A3B8"
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  returnKeyType="done"
                />
                <Pressable
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeButton}
                  hitSlop={8}
                >
                  <Text style={styles.eyeButtonText}>
                    {showPassword ? "Hide" : "Show"}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Submit Button */}
            <Pressable
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.submitButtonPressed,
                (isLoading || signupDisabled) && styles.submitButtonDisabled,
              ]}
              onPress={handleSignup}
              disabled={isLoading || signupDisabled}
            >
              {isLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text style={styles.submitButtonText}>
                    Creating Account...
                  </Text>
                </View>
              ) : (
                <Text style={styles.submitButtonText}>Create Account</Text>
              )}
            </Pressable>
          </View>

          {/* Footer - Switch to Login */}
          <View style={styles.footerContainer}>
            <Text style={styles.footerText}>Already have an account? </Text>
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
    marginBottom: 16,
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
    width: 64,
    height: 64,
    borderRadius: 32,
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
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 300,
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
  inputGroupLast: {
    marginBottom: 22,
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
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: "#0F172A",
  },
  eyeButton: {
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  eyeButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4F46E5",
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
  footerContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 24,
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
