import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { useAuth } from "@/context/auth-context";
import { getInitials } from "@/lib/avatar";

interface UserAvatarProps {
  size?: number;
  borderColor?: string;
  borderWidth?: number;
  nameOverride?: string;
  style?: StyleProp<ViewStyle>;
}

export function UserAvatar({
  size = 44,
  borderColor = "#C7D2FE",
  borderWidth = 1.5,
  nameOverride,
  style,
}: UserAvatarProps) {
  const { avatarUrl, displayName, user, userProfile } = useAuth();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const resolvedName =
    nameOverride ??
    userProfile?.name ??
    displayName ??
    user?.displayName ??
    "Teacher";
  const initials = getInitials(resolvedName);
  const showFallback = !avatarUrl || failedUrl === avatarUrl;
  const radius = size / 2;

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderColor,
          borderWidth,
        },
        style,
      ]}
    >
      {showFallback ? (
        <Text
          style={[
            styles.initials,
            { fontSize: Math.max(10, Math.round(size * 0.36)) },
          ]}
        >
          {initials}
        </Text>
      ) : (
        <Image
          source={{ uri: avatarUrl }}
          style={styles.image}
          contentFit="cover"
          transition={180}
          cachePolicy="memory-disk"
          onError={() => setFailedUrl(avatarUrl)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  initials: {
    fontWeight: "700",
    color: "#4F46E5",
  },
});
