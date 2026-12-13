import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ASHA_WORKER_PROFILE } from "@/context/RoleContext";
import { getRecordsByWorker, updateFollowUpStatus } from "@/db/database";
import type { VisitRecord } from "@/domain/types";

const RISK_ORDER: Record<string, number> = {
  high: 0,
  moderate: 1,
  normal: 2,
};

function formatCategoryLabel(category: VisitRecord["category"]): string {
  if (category === "pregnancy") return "Pregnancy ANC";
  if (category === "vaccination") return "Vaccination";
  return "General Vitals";
}

export default function HighRiskAlertsScreen() {
  const [alerts, setAlerts] = useState<VisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const records = await getRecordsByWorker(ASHA_WORKER_PROFILE.id);
      const pending = records
        .filter(
          (r) =>
            (r.riskLevel === "high" || r.riskLevel === "moderate") &&
            r.followUpStatus === "pending",
        )
        .sort((a, b) => {
          const rankDiff =
            (RISK_ORDER[a.riskLevel] ?? 2) - (RISK_ORDER[b.riskLevel] ?? 2);
          if (rankDiff !== 0) {
            return rankDiff;
          }
          return b.createdAt.localeCompare(a.createdAt);
        });
      setAlerts(pending);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAlerts();
    }, [loadAlerts]),
  );

  const handleMarkFollowedUp = async (id: string) => {
    setUpdatingId(id);
    try {
      await updateFollowUpStatus(id, "followed_up");
      await loadAlerts();
    } finally {
      setUpdatingId(null);
    }
  };

  const highCount = alerts.filter((a) => a.riskLevel === "high").length;
  const modCount = alerts.filter((a) => a.riskLevel === "moderate").length;

  return (
    <View style={styles.container}>
      <View style={styles.summaryBar}>
        <View style={styles.countPillHigh}>
          <Text style={styles.countTextHigh}>{highCount} High Risk</Text>
        </View>
        <View style={styles.countPillMod}>
          <Text style={styles.countTextMod}>{modCount} Moderate Risk</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0F766E" />
        </View>
      ) : (
        <FlatList
          data={alerts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>All Alerts Followed Up</Text>
              <Text style={styles.emptySubtitle}>
                No pending high or moderate risk cases in your queue.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isHigh = item.riskLevel === "high";
            const busy = updatingId === item.id;
            return (
              <View
                style={[
                  styles.card,
                  isHigh ? styles.cardHigh : styles.cardModerate,
                ]}
              >
                <View style={styles.cardHeader}>
                  <View
                    style={[
                      styles.riskBadge,
                      isHigh ? styles.badgeHigh : styles.badgeModerate,
                    ]}
                  >
                    <Text style={styles.riskBadgeText}>
                      {isHigh ? "HIGH RISK" : "MODERATE"}
                    </Text>
                  </View>
                  <Text style={styles.categoryTag}>
                    {formatCategoryLabel(item.category)}
                  </Text>
                </View>

                <Text style={styles.patientName}>
                  {item.patientName}
                  {item.patientAge !== null ? `, ${item.patientAge} yrs` : ""}
                </Text>
                <Text style={styles.wardText}>{item.wardOrVillage}</Text>

                <View style={styles.flagsBox}>
                  {item.riskFlags.map((flag) => (
                    <Text
                      key={flag}
                      style={[
                        styles.flagLine,
                        isHigh ? styles.flagHigh : styles.flagModerate,
                      ]}
                    >
                      • {flag}
                    </Text>
                  ))}
                </View>

                <View style={styles.actionBox}>
                  <Text style={styles.actionLabel}>Recommended PHC Action</Text>
                  <Text style={styles.actionText}>{item.recommendedAction}</Text>
                </View>

                <Pressable
                  testID={`follow-up-${item.id}`}
                  disabled={busy}
                  onPress={() => void handleMarkFollowedUp(item.id)}
                  style={({ pressed }) => [
                    styles.followUpBtn,
                    busy && styles.btnDisabled,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.followUpBtnText}>
                    {busy ? "Updating..." : "Mark Followed Up"}
                  </Text>
                </Pressable>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F1F5F9",
  },
  summaryBar: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  countPillHigh: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  countTextHigh: {
    color: "#991B1B",
    fontSize: 12,
    fontWeight: "800",
  },
  countPillMod: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  countTextMod: {
    color: "#92400E",
    fontSize: 12,
    fontWeight: "800",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  emptyBox: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 14,
    padding: 20,
    alignItems: "center",
    gap: 4,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#065F46",
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#047857",
    textAlign: "center",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 2,
    padding: 14,
    gap: 8,
  },
  cardHigh: {
    borderColor: "#DC2626",
  },
  cardModerate: {
    borderColor: "#D97706",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  riskBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeHigh: {
    backgroundColor: "#DC2626",
  },
  badgeModerate: {
    backgroundColor: "#D97706",
  },
  riskBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  categoryTag: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  patientName: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  wardText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  flagsBox: {
    gap: 3,
    marginTop: 2,
  },
  flagLine: {
    fontSize: 13,
    fontWeight: "700",
  },
  flagHigh: {
    color: "#991B1B",
  },
  flagModerate: {
    color: "#92400E",
  },
  actionBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 10,
    gap: 2,
  },
  actionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
  },
  actionText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E293B",
    lineHeight: 18,
  },
  followUpBtn: {
    backgroundColor: "#0F766E",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
    marginTop: 2,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  btnPressed: {
    opacity: 0.85,
  },
  followUpBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
