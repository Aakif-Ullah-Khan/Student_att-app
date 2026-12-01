import { useEffect } from "react";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { AuthProvider, useAuth } from "@/context/auth-context";

if (Platform.OS !== "web") {
  SplashScreen.preventAutoHideAsync().catch(() => {});
}

function RootNavigator() {
  const { user, role, isTeacherApproved, isInitializing } = useAuth();

  useEffect(() => {
    if (!isInitializing && Platform.OS !== "web") {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isInitializing]);

  if (isInitializing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  const isLoggedOut = !user;
  const isAdminUser = Boolean(user) && role === "admin";
  const isPendingTeacher = Boolean(user) && role === "teacher" && !isTeacherApproved;
  const isActiveTeacher = Boolean(user) && isTeacherApproved;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Protected guard={isLoggedOut} redirectTo="/">
        <Stack.Screen name="(aut)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={isPendingTeacher} redirectTo="/">
        <Stack.Screen name="pending-approval" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={isAdminUser} redirectTo="/">
        <Stack.Screen name="admin-notice" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={isActiveTeacher} redirectTo="/">
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
});
