import { Stack } from "expo-router";
import React from "react";
import { RoleProvider } from "@/context/RoleContext";

export default function RootLayout() {
  return (
    <RoleProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(asha)" />
        <Stack.Screen name="(supervisor)" />
      </Stack>
    </RoleProvider>
  );
}
