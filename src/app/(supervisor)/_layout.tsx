import { Tabs } from "expo-router";
import React from "react";
import { Text } from "react-native";
import { RoleSwitcherButton } from "@/components/RoleSwitcherButton";

export default function SupervisorTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: "#1D4ED8" },
        headerTintColor: "#FFFFFF",
        headerTitleStyle: { fontWeight: "700", fontSize: 16 },
        headerRight: () => <RoleSwitcherButton currentRole="phc_supervisor" />,
        tabBarActiveTintColor: "#1D4ED8",
        tabBarInactiveTintColor: "#64748B",
        tabBarLabelStyle: { fontSize: 12, fontWeight: "700" },
      }}
    >
      <Tabs.Screen
        name="triage"
        options={{
          title: "PHC Triage • Dr. R. Deshmukh",
          tabBarLabel: "Triage",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>🩺</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="overview"
        options={{
          title: "Ward & Category Overview",
          tabBarLabel: "Overview",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>📊</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="export"
        options={{
          title: "PHC Report Export",
          tabBarLabel: "Export",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>📤</Text>
          ),
        }}
      />
    </Tabs>
  );
}
