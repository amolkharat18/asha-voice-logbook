import { Tabs } from "expo-router";
import React from "react";
import { Text } from "react-native";
import { RoleSwitcherButton } from "@/components/RoleSwitcherButton";

export default function AshaTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: "#0F766E" },
        headerTintColor: "#FFFFFF",
        headerTitleStyle: { fontWeight: "700", fontSize: 16 },
        headerRight: () => <RoleSwitcherButton currentRole="asha_worker" />,
        tabBarActiveTintColor: "#0F766E",
        tabBarInactiveTintColor: "#64748B",
        tabBarLabelStyle: { fontSize: 12, fontWeight: "700" },
      }}
    >
      <Tabs.Screen
        name="record"
        options={{
          title: "Record Visit • Sunita Patil",
          tabBarLabel: "Record",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>🎙️</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="alerts"
        options={{
          title: "High-Risk Alerts",
          tabBarLabel: "Alerts",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>🚨</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="logbook"
        options={{
          title: "My Logbook",
          tabBarLabel: "Logbook",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>📋</Text>
          ),
        }}
      />
    </Tabs>
  );
}
