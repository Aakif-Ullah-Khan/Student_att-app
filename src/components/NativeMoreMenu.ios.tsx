import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import {
  Button,
  Host,
  Image as SwiftUIImage,
  Menu as SwiftUIMenu,
  Section,
  Toggle,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  buttonStyle,
  contentShape,
  disabled as disabledModifier,
  frame,
  glassEffect,
  menuIndicator,
  menuStyle,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { MenuView, type NativeActionEvent } from "@expo/ui/community/menu";
import { supportsLiquidGlass } from "@/components/LiquidGlassSurface";
import {
  dispatchCommunityMenuAction,
  toCommunityMenuActions,
} from "./NativeMoreMenu.shared";
import type {
  NativeMenuActionItem,
  NativeMoreMenuProps,
} from "./NativeMoreMenu.types";

export type {
  NativeMenuActionItem,
  NativeMoreMenuProps,
} from "./NativeMoreMenu.types";

function renderSwiftUiAction(
  action: NativeMenuActionItem,
  onSelectAction?: (actionId: string) => void
): React.ReactNode {
  if (action.hidden) {
    return null;
  }

  const handleSelect = () => {
    action.onPress?.();
    onSelectAction?.(action.id);
  };

  if (action.subactions && action.subactions.length > 0) {
    const nestedItems = action.subactions.map((subaction) =>
      renderSwiftUiAction(subaction, onSelectAction)
    );

    if (action.displayInline) {
      return (
        <Section key={action.id} title={action.title || undefined}>
          {nestedItems}
        </Section>
      );
    }

    return (
      <SwiftUIMenu
        key={action.id}
        label={action.title}
        systemImage={action.sfSymbol}
      >
        {nestedItems}
      </SwiftUIMenu>
    );
  }

  const itemModifiers = action.disabled ? [disabledModifier(true)] : undefined;

  if (action.checked !== undefined) {
    return (
      <Toggle
        key={action.id}
        label={action.title}
        systemImage={action.sfSymbol}
        isOn={action.checked}
        onIsOnChange={handleSelect}
        modifiers={itemModifiers}
      />
    );
  }

  return (
    <Button
      key={action.id}
      label={action.title}
      systemImage={action.sfSymbol}
      role={action.destructive ? "destructive" : undefined}
      onPress={handleSelect}
      modifiers={itemModifiers}
    />
  );
}

/**
 * Reusable 3-dot menu backed by native iOS SwiftUI `Menu` (`UIMenu`),
 * featuring Liquid Glass circular trigger styling on iOS 26+.
 */
export function NativeMoreMenu({
  actions,
  onSelectAction,
  title,
  shouldOpenOnLongPress = false,
  size = 32,
  icon = "ellipsis",
  tintColor = "#0F172A",
  trigger,
  accessibilityLabel: a11yLabel = "More options",
  style,
  testID,
}: NativeMoreMenuProps) {
  const useGlass = supportsLiquidGlass();

  const communityActions = useMemo(
    () => toCommunityMenuActions(actions),
    [actions]
  );

  if (trigger || shouldOpenOnLongPress) {
    const handlePressAction = (event: NativeActionEvent) => {
      dispatchCommunityMenuAction(event, actions, onSelectAction);
    };

    return (
      <MenuView
        title={title}
        actions={communityActions}
        onPressAction={handlePressAction}
        shouldOpenOnLongPress={shouldOpenOnLongPress}
        style={trigger ? style : [{ width: size, height: size }, style]}
        testID={testID}
      >
        {trigger ?? (
          <View
            style={[
              styles.fallbackTriggerCircle,
              { width: size, height: size, borderRadius: size / 2 },
            ]}
            accessibilityLabel={a11yLabel}
          />
        )}
      </MenuView>
    );
  }

  const menuItems = actions.map((action) =>
    renderSwiftUiAction(action, onSelectAction)
  );

  return (
    <View style={[{ width: size, height: size }, style]} testID={testID}>
      <Host
        colorScheme="light"
        ignoreSafeArea="all"
        style={styles.hostFill}
      >
        <SwiftUIMenu
          label={
            <SwiftUIImage
              systemName={icon}
              size={Math.round(size * 0.44)}
              color={tintColor}
              modifiers={[
                frame({ width: size, height: size }),
                contentShape(shapes.circle()),
                useGlass
                  ? glassEffect({
                      glass: { variant: "regular", interactive: true },
                      shape: "circle",
                    })
                  : background("#F1F5F9", shapes.circle()),
                accessibilityLabel(a11yLabel),
              ]}
            />
          }
          modifiers={[
            menuStyle("button"),
            buttonStyle("plain"),
            menuIndicator("hidden"),
          ]}
        >
          {title ? <Section title={title}>{menuItems}</Section> : menuItems}
        </SwiftUIMenu>
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  hostFill: {
    flex: 1,
  },
  fallbackTriggerCircle: {
    backgroundColor: "#F1F5F9",
  },
});
