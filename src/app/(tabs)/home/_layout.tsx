import { Platform } from "react-native";
import { Stack } from "expo-router";
import { supportsLiquidGlass } from "@/components/LiquidGlassSurface";

export default function HomeLayout() {
  const isIos = Platform.OS === "ios";
  const useGlass = supportsLiquidGlass();

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen
        name="[classId]"
        options={{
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
