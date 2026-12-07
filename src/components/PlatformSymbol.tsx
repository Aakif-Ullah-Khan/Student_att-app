import React, { type ComponentProps } from "react";
import { Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SymbolView } from "expo-symbols";
import type { SFSymbol } from "sf-symbols-typescript";

interface PlatformSymbolProps {
  sf: SFSymbol;
  ionicon: ComponentProps<typeof Ionicons>["name"];
  size?: number;
  color?: string;
}

/**
 * Renders native SF Symbols on iOS and Ionicons on Android/Web.
 */
export function PlatformSymbol({
  sf,
  ionicon,
  size = 24,
  color = "#4F46E5",
}: PlatformSymbolProps) {
  if (Platform.OS === "ios") {
    return (
      <SymbolView
        name={sf}
        size={size}
        tintColor={color}
        fallback={<Ionicons name={ionicon} size={size} color={color} />}
      />
    );
  }

  return <Ionicons name={ionicon} size={size} color={color} />;
}
