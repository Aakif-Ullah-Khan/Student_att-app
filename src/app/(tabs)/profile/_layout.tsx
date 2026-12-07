import { Platform } from "react-native";
import { Stack } from "expo-router";
import { supportsLiquidGlass } from "@/components/LiquidGlassSurface";

export default function ProfileLayout() {
  const isIos = Platform.OS === "ios";
  const useGlass = supportsLiquidGlass();

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="index"
        options={{
          title: "Profile",
          headerShown: isIos,
          headerTransparent: isIos,
          headerLargeTitle: isIos,
          headerBlurEffect:
            isIos && !useGlass ? "systemChromeMaterial" : undefined,
          headerTintColor: "#4F46E5",
          headerShadowVisible: false,
          headerLargeTitleShadowVisible: false,
          contentStyle: { backgroundColor: "#F8FAFC" },
        }}
      />
      <Stack.Screen
        name="editprofile"
        options={{
          title: "Edit Profile",
          headerShown: isIos,
          headerTransparent: isIos,
          headerBlurEffect:
            isIos && !useGlass ? "systemChromeMaterial" : undefined,
          headerTintColor: "#4F46E5",
          headerShadowVisible: false,
          contentStyle: { backgroundColor: "#F8FAFC" },
        }}
      />
    </Stack>
  );
}
