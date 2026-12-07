import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { MenuView, type NativeActionEvent } from "@expo/ui/community/menu";
import {
  dispatchCommunityMenuAction,
  toCommunityMenuActions,
} from "./NativeMoreMenu.shared";
import type { NativeMoreMenuProps } from "./NativeMoreMenu.types";

export type {
  NativeMenuActionItem,
  NativeMoreMenuProps,
} from "./NativeMoreMenu.types";

/**
 * Reusable 3-dot menu backed by Android Material 3 Jetpack Compose `DropdownMenu`.
 */
export function NativeMoreMenu({
  actions,
  onSelectAction,
  title,
  shouldOpenOnLongPress = false,
  size = 32,
  androidIcon = "ellipsis-horizontal",
  tintColor = "#334155",
  trigger,
  accessibilityLabel = "More options",
  style,
  testID,
}: NativeMoreMenuProps) {
  const communityActions = useMemo(
    () => toCommunityMenuActions(actions),
    [actions]
  );

  const handlePressAction = (event: NativeActionEvent) => {
    dispatchCommunityMenuAction(event, actions, onSelectAction);
  };

  return (
    <MenuView
      title={title}
      actions={communityActions}
      onPressAction={handlePressAction}
      shouldOpenOnLongPress={shouldOpenOnLongPress}
      style={style}
      testID={testID}
    >
      {trigger ?? (
        <View
          style={[
            styles.triggerCircle,
            { width: size, height: size, borderRadius: size / 2 },
          ]}
          accessibilityLabel={accessibilityLabel}
          accessibilityRole="button"
        >
          <Ionicons
            name={androidIcon}
            size={Math.round(size * 0.54)}
            color={tintColor}
          />
        </View>
      )}
    </MenuView>
  );
}

const styles = StyleSheet.create({
  triggerCircle: {
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
});
