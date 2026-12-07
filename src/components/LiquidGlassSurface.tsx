import React from "react";
import {
  Platform,
  View,
  type ColorValue,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  GlassContainer,
  GlassView,
  isLiquidGlassAvailable,
  type GlassColorScheme,
  type GlassEffectStyleConfig,
  type GlassStyle,
} from "expo-glass-effect";

export function supportsLiquidGlass(): boolean {
  return Platform.OS === "ios" && isLiquidGlassAvailable();
}

interface LiquidGlassSurfaceProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /**
   * Applied only when Liquid Glass is unavailable (Android, Web, or older iOS).
   */
  fallbackStyle?: StyleProp<ViewStyle>;
  glassEffectStyle?: GlassStyle | GlassEffectStyleConfig;
  tintColor?: ColorValue;
  isInteractive?: boolean;
  colorScheme?: GlassColorScheme;
}

/**
 * Renders an authentic iOS Liquid Glass surface when available and falls back
 * cleanly to a standard View with `fallbackStyle` on Android, Web, and older iOS.
 */
export function LiquidGlassSurface({
  children,
  style,
  fallbackStyle,
  glassEffectStyle = "regular",
  tintColor,
  isInteractive = false,
  colorScheme = "light",
}: LiquidGlassSurfaceProps) {
  if (supportsLiquidGlass()) {
    return (
      <GlassView
        glassEffectStyle={glassEffectStyle}
        tintColor={tintColor}
        isInteractive={isInteractive}
        colorScheme={colorScheme}
        style={style}
      >
        {children}
      </GlassView>
    );
  }

  return <View style={[style, fallbackStyle]}>{children}</View>;
}

interface LiquidGlassGroupProps {
  children: React.ReactNode;
  spacing?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Groups nearby `LiquidGlassSurface` elements on iOS 26+ so their glass shapes
 * visually merge and interact seamlessly.
 */
export function LiquidGlassGroup({
  children,
  spacing = 8,
  style,
}: LiquidGlassGroupProps) {
  if (supportsLiquidGlass()) {
    return (
      <GlassContainer spacing={spacing} style={style}>
        {children}
      </GlassContainer>
    );
  }

  return <View style={style}>{children}</View>;
}
