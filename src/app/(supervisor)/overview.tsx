import { useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getAllRecords } from "@/db/database";
import type { VisitCategory, VisitRecord } from "@/domain/types";
import { formatCategoryName } from "@/services/csvExport";

const CATEGORIES: VisitCategory[] = [
  "pregnancy",
  "vaccination",
  "general_vitals",
];

interface GroupStats {
  key: string;
  label: string;
  total: number;
  high: number;
  moderate: number;
  normal: number;
  pending: number;
}

function summarizeGroup(
  key: string,
  label: string,
  items: VisitRecord[],
): GroupStats {
  return {
    key,
    label,
    total: items.length,
    high: items.filter((r) => r.riskLevel === "high").length,
    moderate: items.filter((r) => r.riskLevel === "moderate").length,
    normal: items.filter((r) => r.riskLevel === "normal").length,
    pending: items.filter((r) => r.followUpStatus === "pending").length,
  };
}

function StatBar({ stats, maxTotal }: { stats: GroupStats; maxTotal: number }) {
  const safeMax = Math.max(1, maxTotal);
  const totalWidthPct = Math.round((stats.total / safeMax) * 100);
  const highSharePct =
    stats.total > 0 ? Math.round((stats.high / stats.total) * 100) : 0;

  return (
    <View style={styles.statRow}>
      <View style={styles.statHeader}>
        <Text style={styles.statLabel}>{stats.label}</Text>
        <Text style={styles.statCounts}>
          {stats.total} visits •{" "}
          <Text style={styles.highInline}>{stats.high} high</Text> •{" "}
          {stats.moderate} mod
        </Text>
      </View>

      <View style={styles.barTrack}>
        <View style={[styles.barTotal, { width: `${totalWidthPct}%` }]}>
          {stats.high > 0 ? (
            <View style={[styles.barHigh, { width: `${highSharePct}%` }]} />
          ) : null}
        </View>
      </View>

      <Text style={styles.statSubtext}>
        Pending follow-ups: {stats.pending} • Normal: {stats.normal}
      </Text>
    </View>
  );
}

export default function SupervisorOverviewScreen() {
  const [records, setRecords] = useState<VisitRecord[]>([]);
  const [loading, setLoading] = useState(true);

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

  const categoryStats = useMemo(() => {
    return CATEGORIES.map((cat) =>
      summarizeGroup(
        cat,
        formatCategoryName(cat),
        records.filter((r) => r.category === cat),
      ),
    );
  }, [records]);

  const wardStats = useMemo(() => {
    const grouped = new Map<string, VisitRecord[]>();
    for (const r of records) {
      const key = `${r.wardOrVillage} • ${r.recordedByWorkerName}`;
      const existing = grouped.get(key) ?? [];
      existing.push(r);
      grouped.set(key, existing);
    }

    return Array.from(grouped.entries())
      .map(([key, items]) => summarizeGroup(key, key, items))
      .sort((a, b) => b.high - a.high || b.total - a.total);
  }, [records]);

  const maxCategoryTotal = Math.max(1, ...categoryStats.map((c) => c.total));
  const maxWardTotal = Math.max(1, ...wardStats.map((w) => w.total));

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1D4ED8" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Breakdown by Visit Category</Text>
        <Text style={styles.legendText}>
          Red segment = High-Risk share • Blue bar = Total visits
        </Text>
        {categoryStats.map((stats) => (
          <StatBar key={stats.key} stats={stats} maxTotal={maxCategoryTotal} />
        ))}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Breakdown by Ward & ASHA Worker</Text>
        {wardStats.length === 0 ? (
          <Text style={styles.emptyText}>No visit records available yet.</Text>
        ) : (
          wardStats.map((stats) => (
            <StatBar key={stats.key} stats={stats} maxTotal={maxWardTotal} />
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F1F5F9",
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    gap: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  legendText: {
    fontSize: 12,
    color: "#64748B",
    marginTop: -8,
  },
  statRow: {
    gap: 6,
  },
  statHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  statLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
    flex: 1,
  },
  statCounts: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  highInline: {
    color: "#DC2626",
    fontWeight: "800",
  },
  barTrack: {
    height: 12,
    backgroundColor: "#E2E8F0",
    borderRadius: 999,
    overflow: "hidden",
  },
  barTotal: {
    height: "100%",
    backgroundColor: "#3B82F6",
    borderRadius: 999,
    overflow: "hidden",
  },
  barHigh: {
    height: "100%",
    backgroundColor: "#DC2626",
  },
  statSubtext: {
    fontSize: 11,
    color: "#64748B",
    fontWeight: "600",
  },
  emptyText: {
    fontSize: 13,
    color: "#64748B",
  },
});
