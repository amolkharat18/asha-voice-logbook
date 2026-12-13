import { useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getAllRecords, updateFollowUpStatus } from "@/db/database";
import type { FollowUpStatus, RiskLevel, VisitRecord } from "@/domain/types";
import { formatCategoryName } from "@/services/csvExport";

const RISK_RANK: Record<RiskLevel, number> = {
  high: 0,
  moderate: 1,
  normal: 2,
};

const STATUS_RANK: Record<FollowUpStatus, number> = {
  pending: 0,
  escalated_to_phc: 1,
  followed_up: 2,
};

const RISK_THEME: Record<
  RiskLevel,
  { border: string; badgeBg: string; label: string }
> = {
  high: { border: "#DC2626", badgeBg: "#DC2626", label: "HIGH RISK" },
  moderate: { border: "#D97706", badgeBg: "#D97706", label: "MODERATE" },
  normal: { border: "#059669", badgeBg: "#059669", label: "NORMAL" },
};

function formatStatusLabel(status: FollowUpStatus): string {
  if (status === "escalated_to_phc") return "Escalated to PHC";
  if (status === "followed_up") return "Followed Up";
  return "Pending";
}

export default function SupervisorTriageScreen() {
  const [records, setRecords] = useState<VisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const all = await getAllRecords();
      setRecords(all);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadRecords();
    }, [loadRecords]),
  );

  const kpis = useMemo(() => {
    const totalVisits = records.length;
    const highRiskPending = records.filter(
      (r) => r.riskLevel === "high" && r.followUpStatus === "pending",
    ).length;
    const escalatedToPhc = records.filter(
      (r) => r.followUpStatus === "escalated_to_phc",
    ).length;
    const completedFollowUps = records.filter(
      (r) => r.followUpStatus === "followed_up",
    ).length;

    return {
      totalVisits,
      highRiskPending,
      escalatedToPhc,
      completedFollowUps,
    };
  }, [records]);

  const sortedRecords = useMemo(() => {
    return [...records].sort((a, b) => {
      const rDiff = RISK_RANK[a.riskLevel] - RISK_RANK[b.riskLevel];
      if (rDiff !== 0) return rDiff;
      const sDiff =
        STATUS_RANK[a.followUpStatus] - STATUS_RANK[b.followUpStatus];
      if (sDiff !== 0) return sDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [records]);

  const toggleTranscript = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAction = async (
    record: VisitRecord,
    nextStatus: FollowUpStatus,
  ) => {
    setUpdatingId(record.id);
    try {
      const noteText =
        notesById[record.id] !== undefined
          ? notesById[record.id].trim()
          : (record.supervisorNotes ?? "");
      await updateFollowUpStatus(
        record.id,
        nextStatus,
        noteText ? noteText : null,
      );
      await loadRecords();
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.kpiGrid}>
        <View style={[styles.kpiCard, styles.kpiBlue]}>
          <Text style={styles.kpiValue}>{kpis.totalVisits}</Text>
          <Text style={styles.kpiLabel}>Total Visits</Text>
        </View>
        <View style={[styles.kpiCard, styles.kpiRed]}>
          <Text style={[styles.kpiValue, styles.kpiRedText]}>
            {kpis.highRiskPending}
          </Text>
          <Text style={styles.kpiLabel}>High-Risk Pending</Text>
        </View>
        <View style={[styles.kpiCard, styles.kpiAmber]}>
          <Text style={[styles.kpiValue, styles.kpiAmberText]}>
            {kpis.escalatedToPhc}
          </Text>
          <Text style={styles.kpiLabel}>Escalated to PHC</Text>
        </View>
        <View style={[styles.kpiCard, styles.kpiGreen]}>
          <Text style={[styles.kpiValue, styles.kpiGreenText]}>
            {kpis.completedFollowUps}
          </Text>
          <Text style={styles.kpiLabel}>Completed Follow-Ups</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#1D4ED8" />
        </View>
      ) : (
        <FlatList
          data={sortedRecords}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const theme = RISK_THEME[item.riskLevel];
            const isExpanded = Boolean(expandedIds[item.id]);
            const noteValue =
              notesById[item.id] !== undefined
                ? notesById[item.id]
                : (item.supervisorNotes ?? "");
            const isBusy = updatingId === item.id;
            const showActions =
              item.followUpStatus !== "followed_up" ||
              item.riskLevel === "high";

            return (
              <View style={[styles.card, { borderColor: theme.border }]}>
                <View style={styles.cardHeader}>
                  <View
                    style={[styles.riskBadge, { backgroundColor: theme.badgeBg }]}
                  >
                    <Text style={styles.riskBadgeText}>{theme.label}</Text>
                  </View>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusPillText}>
                      {formatStatusLabel(item.followUpStatus)}
                    </Text>
                  </View>
                </View>

                <Text style={styles.patientTitle}>
                  {item.patientName}
                  {item.patientAge !== null ? `, ${item.patientAge} yrs` : ""}
                </Text>
                <Text style={styles.metaText}>
                  {item.wardOrVillage} • ASHA: {item.recordedByWorkerName} •{" "}
                  {formatCategoryName(item.category)}
                </Text>

                {item.riskFlags.length > 0 ? (
                  <View style={styles.flagsBox}>
                    {item.riskFlags.map((flag) => (
                      <Text key={flag} style={styles.flagText}>
                        • {flag}
                      </Text>
                    ))}
                  </View>
                ) : null}

                <Text style={styles.recommendedText}>
                  Action: {item.recommendedAction}
                </Text>

                <Pressable
                  onPress={() => toggleTranscript(item.id)}
                  style={styles.drawerToggle}
                >
                  <Text style={styles.drawerToggleText}>
                    {isExpanded
                      ? "▲ Hide Raw Transcript"
                      : "▼ Show Raw Transcript"}
                  </Text>
                </Pressable>

                {isExpanded ? (
                  <View style={styles.transcriptDrawer}>
                    <Text style={styles.transcriptLangs}>
                      Detected:{" "}
                      {item.detectedLanguages
                        .map((l) => l.toUpperCase())
                        .join(", ")}
                    </Text>
                    <Text style={styles.transcriptBody}>
                      {item.rawTranscript}
                    </Text>
                  </View>
                ) : null}

                {showActions ? (
                  <View style={styles.actionSection}>
                    <TextInput
                      style={styles.noteInput}
                      value={noteValue}
                      onChangeText={(text) =>
                        setNotesById((prev) => ({ ...prev, [item.id]: text }))
                      }
                      placeholder="Add supervisor clinical note / referral instruction..."
                      placeholderTextColor="#94A3B8"
                    />
                    <View style={styles.actionButtonsRow}>
                      <Pressable
                        testID={`escalate-${item.id}`}
                        disabled={isBusy}
                        onPress={() =>
                          void handleAction(item, "escalated_to_phc")
                        }
                        style={({ pressed }) => [
                          styles.escalateBtn,
                          isBusy && styles.disabledBtn,
                          pressed && styles.pressedBtn,
                        ]}
                      >
                        <Text style={styles.actionBtnText}>
                          Escalate to PHC Referral
                        </Text>
                      </Pressable>
                      <Pressable
                        testID={`resolve-${item.id}`}
                        disabled={isBusy}
                        onPress={() => void handleAction(item, "followed_up")}
                        style={({ pressed }) => [
                          styles.resolveBtn,
                          isBusy && styles.disabledBtn,
                          pressed && styles.pressedBtn,
                        ]}
                      >
                        <Text style={styles.actionBtnText}>Resolve Case</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : item.supervisorNotes ? (
                  <Text style={styles.savedNoteText}>
                    Supervisor Note: {item.supervisorNotes}
                  </Text>
                ) : null}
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
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    padding: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  kpiCard: {
    width: "48.5%",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    gap: 2,
  },
  kpiBlue: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  kpiRed: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  kpiAmber: {
    backgroundColor: "#FFFBEB",
    borderColor: "#FDE68A",
  },
  kpiGreen: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1E3A8A",
  },
  kpiRedText: {
    color: "#991B1B",
  },
  kpiAmberText: {
    color: "#92400E",
  },
  kpiGreenText: {
    color: "#065F46",
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 2,
    padding: 14,
    gap: 8,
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
  riskBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  statusPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
  },
  patientTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  metaText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  flagsBox: {
    backgroundColor: "#FEF2F2",
    borderRadius: 8,
    padding: 8,
    gap: 2,
  },
  flagText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#991B1B",
  },
  recommendedText: {
    fontSize: 13,
    color: "#1E293B",
    fontWeight: "600",
  },
  drawerToggle: {
    paddingVertical: 4,
  },
  drawerToggleText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1D4ED8",
  },
  transcriptDrawer: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  transcriptLangs: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
  },
  transcriptBody: {
    fontSize: 13,
    lineHeight: 19,
    color: "#0F172A",
  },
  actionSection: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 10,
    gap: 8,
  },
  noteInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: "#0F172A",
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: 8,
  },
  escalateBtn: {
    flex: 1.3,
    backgroundColor: "#B91C1C",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  resolveBtn: {
    flex: 1,
    backgroundColor: "#047857",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  actionBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
  },
  disabledBtn: {
    opacity: 0.55,
  },
  pressedBtn: {
    opacity: 0.85,
  },
  savedNoteText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
    backgroundColor: "#F8FAFC",
    padding: 8,
    borderRadius: 8,
  },
});
