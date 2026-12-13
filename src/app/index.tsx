import { useRouter } from "expo-router";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ASHA_WORKER_PROFILE,
  PHC_SUPERVISOR_PROFILE,
  useRole,
} from "@/context/RoleContext";

export default function DemoRoleLoginScreen() {
  const router = useRouter();
  const { setRole, dbReady, dbError } = useRole();

  const handleLoginAsha = () => {
    setRole("asha_worker");
    router.replace("/(asha)/record");
  };

  const handleLoginSupervisor = () => {
    setRole("phc_supervisor");
    router.replace("/(supervisor)/triage");
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>NHM COMMUNITY HEALTH PROTOTYPE</Text>
          <Text style={styles.title}>ASHA Voice Logbook</Text>
          <Text style={styles.subtitle}>
            AI-Assisted Community Health & High-Risk Triage
          </Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusDot,
                dbError
                  ? styles.dotError
                  : dbReady
                    ? styles.dotReady
                    : styles.dotLoading,
              ]}
            />
            <Text style={styles.statusText}>
              {dbError
                ? `SQLite error: ${dbError}`
                : dbReady
                  ? "Local SQLite database ready (8 demo visits loaded)"
                  : "Initializing local SQLite logbook..."}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>1-TAP DEMO ROLE LOGIN</Text>

        <Pressable
          testID="login-asha-button"
          onPress={handleLoginAsha}
          style={({ pressed }) => [
            styles.roleCard,
            styles.ashaCard,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.cardTopRow}>
            <View style={[styles.roleBadge, styles.ashaBadge]}>
              <Text style={styles.roleBadgeText}>FIELD WORKER</Text>
            </View>
            <Text style={styles.arrow}>→</Text>
          </View>
          <Text style={styles.roleTitle}>Login as ASHA Worker</Text>
          <Text style={styles.roleMeta}>{ASHA_WORKER_PROFILE.displayLabel}</Text>
          <Text style={styles.roleDesc}>
            Dictate Marathi, Hindi, or English home-visit notes, verify clinical
            risk alerts, and manage your ward logbook.
          </Text>
        </Pressable>

        <Pressable
          testID="login-supervisor-button"
          onPress={handleLoginSupervisor}
          style={({ pressed }) => [
            styles.roleCard,
            styles.supervisorCard,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.cardTopRow}>
            <View style={[styles.roleBadge, styles.supervisorBadge]}>
              <Text style={styles.roleBadgeText}>SUPERVISOR</Text>
            </View>
            <Text style={styles.arrow}>→</Text>
          </View>
          <Text style={styles.roleTitle}>Login as PHC Supervisor</Text>
          <Text style={styles.roleMeta}>
            {PHC_SUPERVISOR_PROFILE.displayLabel}
          </Text>
          <Text style={styles.roleDesc}>
            Review escalated maternal, AEFI, and acute vitals cases across
            wards and track PHC follow-up actions.
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F1F5F9",
  },
  container: {
    padding: 20,
    gap: 16,
    paddingBottom: 32,
  },
  heroCard: {
    backgroundColor: "#0F766E",
    borderRadius: 18,
    padding: 22,
    gap: 8,
  },
  eyebrow: {
    color: "#99F6E4",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "800",
  },
  subtitle: {
    color: "#CCFBF1",
    fontSize: 15,
    fontWeight: "500",
    lineHeight: 22,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
    backgroundColor: "rgba(15, 23, 42, 0.18)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotReady: {
    backgroundColor: "#34D399",
  },
  dotLoading: {
    backgroundColor: "#FBBF24",
  },
  dotError: {
    backgroundColor: "#F87171",
  },
  statusText: {
    color: "#ECFDF5",
    fontSize: 12,
    fontWeight: "600",
    flex: 1,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.7,
    marginTop: 4,
  },
  roleCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    borderWidth: 2,
    gap: 6,
  },
  ashaCard: {
    borderColor: "#0F766E",
  },
  supervisorCard: {
    borderColor: "#1D4ED8",
  },
  pressed: {
    opacity: 0.85,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ashaBadge: {
    backgroundColor: "#CCFBF1",
  },
  supervisorBadge: {
    backgroundColor: "#DBEAFE",
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: 0.5,
  },
  arrow: {
    fontSize: 20,
    fontWeight: "800",
    color: "#334155",
  },
  roleTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#0F172A",
    marginTop: 2,
  },
  roleMeta: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F766E",
  },
  roleDesc: {
    fontSize: 13,
    color: "#475569",
    lineHeight: 19,
  },
});
