import React, { useRef, useState, type ComponentRef } from "react";
import {
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  NativeMenuActionItem,
  NativeMoreMenuProps,
} from "./NativeMoreMenu.types";

export type {
  NativeMenuActionItem,
  NativeMoreMenuProps,
} from "./NativeMoreMenu.types";

interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const POPOVER_WIDTH = 248;

function renderPopoverItems(
  items: NativeMenuActionItem[],
  onSelect: (item: NativeMenuActionItem) => void,
  depth = 0
): React.ReactNode {
  return items.map((item, index) => {
    if (item.hidden) {
      return null;
    }

    if (item.subactions && item.subactions.length > 0) {
      return (
        <View key={item.id} style={styles.sectionBlock}>
          {index > 0 && <View style={styles.sectionDivider} />}
          {item.title ? (
            <Text style={styles.sectionTitle}>{item.title}</Text>
          ) : null}
          {renderPopoverItems(item.subactions, onSelect, depth + 1)}
        </View>
      );
    }

    const color = item.disabled
      ? "#94A3B8"
      : item.destructive
        ? "#DC2626"
        : "#0F172A";

    return (
      <Pressable
        key={item.id}
        disabled={item.disabled}
        onPress={() => onSelect(item)}
        style={({ pressed }) => [
          styles.menuRow,
          pressed && !item.disabled && styles.menuRowPressed,
          item.disabled && styles.menuRowDisabled,
        ]}
      >
        <View style={styles.menuRowLeft}>
          <View style={styles.checkSlot}>
            {item.checked ? (
              <Ionicons name="checkmark" size={16} color="#4F46E5" />
            ) : null}
          </View>
          <Text
            style={[
              styles.menuRowLabel,
              { color },
              item.destructive && !item.disabled && styles.menuRowDestructive,
            ]}
            numberOfLines={1}
          >
            {item.title}
          </Text>
        </View>
        {item.ionicon ? (
          <Ionicons name={item.ionicon} size={17} color={color} />
        ) : null}
      </Pressable>
    );
  });
}

/**
 * Reusable 3-dot popover menu fallback for Web (and non-iOS/Android targets).
 * On iOS and Android, Metro resolves `.ios.tsx` and `.android.tsx` automatically.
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
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect>({
    x: 24,
    y: 96,
    width: size,
    height: size,
  });

  const openMenu = () => {
    if (triggerRef.current?.measureInWindow) {
      triggerRef.current.measureInWindow(
        (x: number, y: number, width: number, height: number) => {
          setAnchor({ x, y, width, height });
          setIsOpen(true);
        }
      );
      return;
    }
    setIsOpen(true);
  };

  const handleSelectItem = (item: NativeMenuActionItem) => {
    setIsOpen(false);
    item.onPress?.();
    onSelectAction?.(item.id);
  };

  const windowDimensions = Dimensions.get("window");
  const clampedLeft = Math.max(
    12,
    Math.min(
      anchor.x + anchor.width - POPOVER_WIDTH,
      windowDimensions.width - POPOVER_WIDTH - 12
    )
  );
  const popoverTop = Math.min(
    anchor.y + anchor.height + 6,
    Math.max(24, windowDimensions.height - 320)
  );

  return (
    <View ref={triggerRef} collapsable={false} style={style} testID={testID}>
      <Pressable
        onPress={shouldOpenOnLongPress ? undefined : openMenu}
        onLongPress={shouldOpenOnLongPress ? openMenu : undefined}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [
          !trigger && [
            styles.triggerCircle,
            { width: size, height: size, borderRadius: size / 2 },
            pressed && styles.triggerPressed,
          ],
        ]}
      >
        {trigger ?? (
          <Ionicons
            name={androidIcon}
            size={Math.round(size * 0.54)}
            color={tintColor}
          />
        )}
      </Pressable>

      <Modal
        visible={isOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setIsOpen(false)}
        >
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.popoverCard,
              { top: popoverTop, left: clampedLeft, width: POPOVER_WIDTH },
            ]}
          >
            {title ? (
              <View style={styles.popoverHeader}>
                <Text style={styles.popoverTitle}>{title}</Text>
              </View>
            ) : null}
            {renderPopoverItems(actions, handleSelectItem)}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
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
  triggerPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.14)",
  },
  popoverCard: {
    position: "absolute",
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    borderRadius: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    boxShadow: "0 12px 32px rgba(15, 23, 42, 0.16)",
  },
  popoverHeader: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  popoverTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  sectionBlock: {
    paddingTop: 2,
  },
  sectionDivider: {
    height: 6,
    backgroundColor: "#F1F5F9",
    marginVertical: 4,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94A3B8",
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 2,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  menuRowPressed: {
    backgroundColor: "#F1F5F9",
  },
  menuRowDisabled: {
    opacity: 0.55,
  },
  menuRowLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  checkSlot: {
    width: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  menuRowLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },
  menuRowDestructive: {
    fontWeight: "600",
  },
});
