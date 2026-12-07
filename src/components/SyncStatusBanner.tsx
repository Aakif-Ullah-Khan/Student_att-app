import React, { useState, type ComponentProps } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LiquidGlassSurface } from "@/components/LiquidGlassSurface";
import { SyncQueueModal } from "@/components/SyncQueueModal";
import { useClasses } from "@/context/classes-context";

interface SyncStatusBannerProps {
  style?: StyleProp<ViewStyle>;
  showWhenSynced?: boolean;
}

export function SyncStatusBanner({
  style,
  showWhenSynced = false,
}: SyncStatusBannerProps) {
  const { isOnline, isSyncing, pendingSyncCount, conflictCount } = useClasses();
  const [modalVisible, setModalVisible] = useState(false);

  const shouldRender =
    !isOnline ||
    isSyncing ||
    pendingSyncCount > 0 ||
    conflictCount > 0 ||
    showWhenSynced;

  if (!shouldRender) {
    return null;
  }

  let iconName: ComponentProps<typeof Ionicons>["name"] = "cloud-done-outline";
  let tintColor = "#ECFDF5";
  let accentColor = "#047857";
  let borderColor = "#A7F3D0";
  let title = "Online · All Changes Synced";
  let subtitle = "Tap to view offline sync center & cached records";

  if (conflictCount > 0) {
    iconName = "warning-outline";
    tintColor = "#FEF2F2";
    accentColor = "#B91C1C";
    borderColor = "#FECACA";
    title = `${conflictCount} Offline Update${
      conflictCount === 1 ? "" : "s"
    } Need Attention`;
    subtitle = "Locked or rejected by server · Tap to review";
  } else if (isSyncing) {
    iconName = "sync-outline";
    tintColor = "#EEF2FF";
    accentColor = "#4F46E5";
    borderColor = "#C7D2FE";
    title = `Syncing ${pendingSyncCount} Pending Update${
      pendingSyncCount === 1 ? "" : "s"
    }...`;
    subtitle = "Uploading queued offline changes to Firestore";
  } else if (!isOnline) {
    iconName = "cloud-offline-outline";
    tintColor = "#FFFBEB";
    accentColor = "#B45309";
    borderColor = "#FDE68A";
    title =
      pendingSyncCount > 0
        ? `Offline Mode · ${pendingSyncCount} Pending Sync`
        : "Offline Mode · Using Saved Data";
    subtitle =
      pendingSyncCount > 0
        ? "Changes saved locally and will auto-upload when online"
        : "You can view classes and take attendance offline";
  } else if (pendingSyncCount > 0) {
    iconName = "cloud-upload-outline";
    tintColor = "#EEF2FF";
    accentColor = "#4F46E5";
    borderColor = "#C7D2FE";
    title = `${pendingSyncCount} Offline Update${
      pendingSyncCount === 1 ? "" : "s"
    } Ready to Sync`;
    subtitle = "Tap to upload now or inspect pending queue";
  }

  return (
    <>
      <Pressable
        onPress={() => setModalVisible(true)}
        style={({ pressed }) => [
          styles.pressable,
          pressed && styles.pressed,
          style,
        ]}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <LiquidGlassSurface
          glassEffectStyle="regular"
          tintColor={tintColor}
          isInteractive
          style={[styles.bannerBase, { borderColor }]}
          fallbackStyle={{ backgroundColor: tintColor }}
        >
          <View style={styles.leftRow}>
            {isSyncing ? (
              <ActivityIndicator size="small" color={accentColor} />
            ) : (
              <Ionicons name={iconName} size={18} color={accentColor} />
            )}
            <View style={styles.textWrap}>
              <Text style={[styles.title, { color: accentColor }]}>{title}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={16} color={accentColor} />
        </LiquidGlassSurface>
      </Pressable>

      <SyncQueueModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pressable: {
    marginBottom: 14,
  },
  pressed: {
    opacity: 0.85,
  },
  bannerBase: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 10,
  },
  leftRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 11.5,
    color: "#64748B",
    marginTop: 1,
  },
});
