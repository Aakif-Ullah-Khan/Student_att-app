import type { ComponentProps, ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import type { Ionicons } from "@expo/vector-icons";
import type { SFSymbol } from "sf-symbols-typescript";

export interface NativeMenuActionItem {
  /** Unique identifier returned to `onSelectAction` when selected. */
  id: string;
  /** Label shown in the menu. */
  title: string;
  /** Native SF Symbol shown beside the label on iOS. */
  sfSymbol?: SFSymbol;
  /** Ionicon fallback shown in the Web dropdown menu. */
  ionicon?: ComponentProps<typeof Ionicons>["name"];
  /** When set, renders a selection checkmark on iOS (`true` = checked). */
  checked?: boolean;
  /** Renders the action in destructive red styling. */
  destructive?: boolean;
  /** Disables interaction for this item. */
  disabled?: boolean;
  /** Hides this item without removing it from the actions array. */
  hidden?: boolean;
  /** Nested actions rendered as a submenu, or inline section when `displayInline` is true. */
  subactions?: NativeMenuActionItem[];
  /** When `true` with `subactions`, renders items inline as a grouped section with dividers. */
  displayInline?: boolean;
  /** Optional item-level press handler invoked before `onSelectAction`. */
  onPress?: () => void;
}

export interface NativeMoreMenuProps {
  /** Menu items to display when the 3-dot trigger is activated. */
  actions: NativeMenuActionItem[];
  /** Optional shared handler receiving the selected action `id`. */
  onSelectAction?: (actionId: string) => void;
  /** Optional header title shown at the top of the native iOS menu. */
  title?: string;
  /** Opens on long-press instead of tap when true. Defaults to false (single tap). */
  shouldOpenOnLongPress?: boolean;
  /** Diameter of the default circular 3-dot button in points. Defaults to 32. */
  size?: number;
  /** SF Symbol for the iOS trigger icon. Defaults to `"ellipsis"`. */
  icon?: SFSymbol;
  /** Ionicon for the Android/Web trigger icon. Defaults to `"ellipsis-horizontal"`. */
  androidIcon?: ComponentProps<typeof Ionicons>["name"];
  /** Color of the trigger icon. Defaults to `"#0F172A"`. */
  tintColor?: string;
  /** Optional custom trigger view replacing the default circular 3-dot button. */
  trigger?: ReactNode;
  /** Accessibility label for the 3-dot trigger button. */
  accessibilityLabel?: string;
  /** Optional container style applied around the trigger. */
  style?: StyleProp<ViewStyle>;
  /** Optional test identifier passed to the trigger container. */
  testID?: string;
}
