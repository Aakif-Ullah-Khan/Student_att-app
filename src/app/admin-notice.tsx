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
import { UserAvatar } from "@/components/UserAvatar";
import { useAuth } from "@/context/auth-context";

export default function AdminNoticeScreen() {
  const { user, userProfile, displayName, signOut } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const resolvedName =
    userProfile?.name || displayName || user?.displayName || "Administrator";
  const resolvedEmail = userProfile?.email || user?.email || "";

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
            tintColor="#EEF2FF"
            style={styles.badge}
            fallbackStyle={styles.badgeFallback}
          >
            <Ionicons name="shield-checkmark" size={14} color="#4F46E5" />
            <Text style={styles.badgeText}>Administrator Account</Text>
          </LiquidGlassSurface>

          <UserAvatar
            size={76}
            borderWidth={2.5}
            borderColor="#C7D2FE"
            nameOverride={resolvedName}
            style={styles.avatar}
          />

          <Text style={styles.name}>{resolvedName}</Text>
          {resolvedEmail ? (
            <Text style={styles.email}>{resolvedEmail}</Text>
          ) : null}

          <View style={styles.divider} />

          <Text style={styles.title}>Use the Web Admin Panel</Text>
          <Text style={styles.description}>
            This mobile app is exclusively for approved Teachers to view their
            assigned classes and take attendance. Please sign in to the React
            Web Admin Panel to approve teachers, manage classes, add students,
            and review attendance reports.
          </Text>

          <Pressable
            style={({ pressed }) => [
              styles.signOutButton,
              pressed && styles.signOutButtonPressed,
              isSigningOut && styles.buttonDisabled,
            ]}
            onPress={handleSignOut}
            disabled={isSigningOut}
          >
            {isSigningOut ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <View style={styles.buttonRow}>
                <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
                <Text style={styles.signOutButtonText}>Sign Out</Text>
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
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 18,
  },
  badgeFallback: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4F46E5",
  },
  avatar: {
    marginBottom: 10,
  },
  name: {
    fontSize: 19,
    fontWeight: "700",
    color: "#0F172A",
  },
  email: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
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
    marginBottom: 22,
  },
  signOutButton: {
    width: "100%",
    backgroundColor: "#EF4444",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  signOutButtonPressed: {
    backgroundColor: "#DC2626",
  },
  signOutButtonText: {
    color: "#FFFFFF",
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
});
