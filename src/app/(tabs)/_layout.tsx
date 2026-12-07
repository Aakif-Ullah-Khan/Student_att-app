import { Platform } from "react-native";
import { Tabs, useSegments } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { Ionicons } from "@expo/vector-icons";
import { UserAvatar } from "@/components/UserAvatar";
import { ClassesProvider } from "@/context/classes-context";

export const unstable_settings = {
  anchor: "home",
};

const BASE_TAB_BAR_STYLE = {
  backgroundColor: "#FFFFFF",
  borderTopColor: "#E2E8F0",
  borderTopWidth: 1,
  ...Platform.select({
    web: {
      height: 62,
      paddingBottom: 8,
      paddingTop: 6,
    },
  }),
};

const HIDDEN_TAB_SEGMENTS = new Set(["editprofile", "[classId]"]);

function IosLiquidGlassTabs({ hideTabBar }: { hideTabBar: boolean }) {
  return (
    <NativeTabs
      tintColor="#4F46E5"
      blurEffect="systemChromeMaterial"
      minimizeBehavior="onScrollDown"
      hidden={hideTabBar}
    >
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Icon
          sf={{ default: "house", selected: "house.fill" }}
          md="home"
        />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon
          sf={{
            default: "person.crop.circle",
            selected: "person.crop.circle.fill",
          }}
          md="person"
        />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function StandardTabs({ hideTabBar }: { hideTabBar: boolean }) {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#4F46E5",
        tabBarInactiveTintColor: "#64748B",
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "600",
        },
        tabBarStyle: hideTabBar ? { display: "none" } : BASE_TAB_BAR_STYLE,
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              size={size}
              color={
                typeof color === "string"
                  ? color
                  : focused
                    ? "#4F46E5"
                    : "#64748B"
              }
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ focused, size }) => (
            <UserAvatar
              size={size}
              borderWidth={focused ? 2 : 1}
              borderColor={focused ? "#4F46E5" : "#CBD5E1"}
            />
          ),
        }}
      />
    </Tabs>
  );
}

export default function TabsLayout() {
  const segments: readonly string[] = useSegments();
  const hideTabBar = segments.some((segment) =>
    HIDDEN_TAB_SEGMENTS.has(segment)
  );

  return (
    <ClassesProvider>
      {Platform.OS === "ios" ? (
        <IosLiquidGlassTabs hideTabBar={hideTabBar} />
      ) : (
        <StandardTabs hideTabBar={hideTabBar} />
      )}
    </ClassesProvider>
  );
}
