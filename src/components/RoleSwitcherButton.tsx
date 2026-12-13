import { useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useRole } from "@/context/RoleContext";
import type { UserRole } from "@/domain/types";

interface RoleSwitcherButtonProps {
  currentRole: UserRole;
}

export function RoleSwitcherButton({ currentRole }: RoleSwitcherButtonProps) {
  const router = useRouter();
  const { setRole } = useRole();

  const targetRole: UserRole =
    currentRole === "asha_worker" ? "phc_supervisor" : "asha_worker";
  const label =
    currentRole === "asha_worker" ? "Switch: PHC" : "Switch: ASHA";

  const handleSwitch = () => {
    setRole(targetRole);
    if (targetRole === "phc_supervisor") {
      router.replace("/(supervisor)/triage");
    } else {
      router.replace("/(asha)/record");
    }
  };

  return (
    <Pressable
      testID="role-switcher-button"
      onPress={handleSwitch}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.45)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    marginRight: 10,
  },
  pressed: {
    opacity: 0.75,
  },
  pillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
