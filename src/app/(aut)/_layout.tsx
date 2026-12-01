import { Stack } from "expo-router";

export const unstable_settings = {
  anchor: "login",
};

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="signup" options={{ headerShown: false }} />
      <Stack.Screen name="forgotpass" options={{ headerShown: false }} />
    </Stack>
  );
}
