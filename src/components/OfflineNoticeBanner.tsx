import React from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { checkInternetReachability } from "@/lib/networkStatus";

interface OfflineNoticeBannerProps {
  visible: boolean;
  message: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Checks whether the device has live internet connectivity before attempting an
 * online-only Firebase Auth or Admin verification action.
 */
export async function checkOnlineBeforeAction(
  isCurrentlyOnline: boolean,
  offlineErrorMessage: string
): Promise<string | null> {
  if (isCurrentlyOnline) {
    return null;
  }

  const reachable = await checkInternetReachability();
  return reachable ? null : offlineErrorMessage;
}

/**
 * Displays a consistent inline amber notice banner on authentication and
 * verification screens when the device is offline.
 */
export function OfflineNoticeBanner({
  visible,
  message,
  style,
}: OfflineNoticeBannerProps) {
  if (!visible) {
    return null;
  }

  return (
    <View style={[styles.banner, style]}>
      <PlatformSymbol
        sf="wifi.slash"
        ionicon="cloud-offline-outline"
        size={17}
        color="#B45309"
      />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  text: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: "#92400E",
  },
});
