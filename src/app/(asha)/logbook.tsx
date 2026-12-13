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
import { ASHA_WORKER_PROFILE } from "@/context/RoleContext";
import { getRecordsByWorker } from "@/db/database";
import type { RiskLevel, VisitCategory, VisitRecord } from "@/domain/types";

type CategoryFilter = "all" | VisitCategory;

const CATEGORY_FILTERS: { key: CategoryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pregnancy", label: "Pregnancy" },
  { key: "vaccination", label: "Vaccination" },
  { key: "general_vitals", label: "Vitals" },
];

const RISK_BADGE_STYLE: Record<
  RiskLevel,
  { bg: string; text: string; label: string }
> = {
  high: { bg: "#FEE2E2", text: "#991B1B", label: "HIGH" },
  moderate: { bg: "#FEF3C7", text: "#92400E", label: "MODERATE" },
  normal: { bg: "#D1FAE5", text: "#065F46", label: "NORMAL" },
};

function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function summarizeRecord(item: VisitRecord): string {
  const parts: string[] = [];
  if (item.vitals?.bpSystolic && item.vitals?.bpDiastolic) {
    parts.push(`BP ${item.vitals.bpSystolic}/${item.vitals.bpDiastolic}`);
  }
  if (item.pregnancy?.hemoglobin !== null && item.pregnancy?.hemoglobin !== undefined) {
    parts.push(`Hb ${item.pregnancy.hemoglobin}`);
  }
  if (item.vitals?.temperatureF) {
    parts.push(`Temp ${item.vitals.temperatureF}°F`);
  }
  if (item.vitals?.spo2) {
    parts.push(`SpO2 ${item.vitals.spo2}%`);
  }
  if (item.vaccination?.vaccinesGiven?.length) {
    parts.push(item.vaccination.vaccinesGiven.join(", "));
  }
  return parts.length > 0 ? parts.join(" • ") : item.rawTranscript.slice(0, 72);
}

export default function MyLogbookScreen() {
  const [records, setRecords] = useState<VisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await getRecordsByWorker(ASHA_WORKER_PROFILE.id);
      setRecords(rows);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadRecords();
    }, [loadRecords]),
  );

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (categoryFilter !== "all" && r.category !== categoryFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        r.patientName.toLowerCase().includes(query) ||
        r.wardOrVillage.toLowerCase().includes(query)
      );
    });
  }, [records, searchQuery, categoryFilter]);

  return (
    <View style={styles.container}>
      <View style={styles.controls}>
        <TextInput
          testID="logbook-search-input"
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search by patient name or ward..."
          placeholderTextColor="#94A3B8"
        />

        <View style={styles.filterRow}>
          {CATEGORY_FILTERS.map((chip) => {
            const active = categoryFilter === chip.key;
            return (
              <Pressable
                key={chip.key}
                testID={`filter-${chip.key}`}
                onPress={() => setCategoryFilter(chip.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0F766E" />
        </View>
      ) : (
        <FlatList
          data={filteredRecords}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No Matching Visits</Text>
              <Text style={styles.emptySubtitle}>
                Try clearing your search or category filter.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const riskStyle = RISK_BADGE_STYLE[item.riskLevel];
            return (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.patientName}>
                    {item.patientName}
                    {item.patientAge !== null ? `, ${item.patientAge}y` : ""}
                  </Text>
                  <View
                    style={[styles.riskBadge, { backgroundColor: riskStyle.bg }]}
                  >
                    <Text
                      style={[styles.riskBadgeText, { color: riskStyle.text }]}
                    >
                      {riskStyle.label}
                    </Text>
                  </View>
                </View>

                <Text style={styles.metaLine}>
                  {item.wardOrVillage} • {formatDateShort(item.createdAt)}
                </Text>

                <Text style={styles.summaryLine}>{summarizeRecord(item)}</Text>

                <View style={styles.pillsRow}>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusText}>
                      {item.followUpStatus === "followed_up"
                        ? "Followed Up"
                        : item.followUpStatus === "escalated_to_phc"
                          ? "Escalated to PHC"
                          : "Pending"}
                    </Text>
                  </View>
                  {item.detectedLanguages.map((lang) => (
                    <View key={lang} style={styles.langPill}>
                      <Text style={styles.langText}>{lang.toUpperCase()}</Text>
                    </View>
                  ))}
                </View>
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
  controls: {
    backgroundColor: "#FFFFFF",
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 10,
  },
  searchInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: "#0F172A",
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  filterChipActive: {
    backgroundColor: "#0F766E",
    borderColor: "#0F766E",
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    padding: 14,
    gap: 10,
    paddingBottom: 32,
  },
  emptyBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
    gap: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#64748B",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 13,
    gap: 6,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  patientName: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    flex: 1,
  },
  riskBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  riskBadgeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  metaLine: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
  },
  summaryLine: {
    fontSize: 13,
    color: "#1E293B",
    fontWeight: "600",
  },
  pillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  statusPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
  },
  langPill: {
    backgroundColor: "#CCFBF1",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  langText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0F766E",
  },
});
