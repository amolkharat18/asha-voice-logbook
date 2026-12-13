import { File, Paths } from "expo-file-system";
import { useFocusEffect } from "expo-router";
import * as Sharing from "expo-sharing";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getAllRecords } from "@/db/database";
import type { VisitRecord } from "@/domain/types";
import {
  buildPhcCsvReport,
  formatCategoryName,
  getPhcReportFilename,
} from "@/services/csvExport";

type ExportFilter = "all" | "high";

export default function SupervisorExportScreen() {
  const [records, setRecords] = useState<VisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ExportFilter>("all");
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previewCsv, setPreviewCsv] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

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

  const filteredRecords = useMemo(() => {
    if (filter === "high") {
      return records.filter((r) => r.riskLevel === "high");
    }
    return records;
  }, [records, filter]);

  const handleExportAndShare = async () => {
    if (exporting) return;
    setExporting(true);
    setStatusMessage(null);
    setCopiedMsg(null);

    try {
      const filename = getPhcReportFilename();
      const csvContent = buildPhcCsvReport(filteredRecords);

      if (Platform.OS === "web") {
        setPreviewCsv(csvContent);
        setStatusMessage(
          `Generated ${filename} (${filteredRecords.length} records). Use Copy or Download below.`,
        );
        return;
      }

      const file = new File(Paths.cache, filename);
      file.create({ overwrite: true });
      file.write(csvContent);

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(file.uri, {
          mimeType: "text/csv",
          dialogTitle: `Share ${filename}`,
          UTI: "public.comma-separated-values-text",
        });
        setStatusMessage(
          `Exported ${filename} (${filteredRecords.length} records) via OS Share Sheet.`,
        );
      } else {
        setPreviewCsv(csvContent);
        setStatusMessage(
          `Saved ${filename} (${filteredRecords.length} records). Native share sheet unavailable; showing preview.`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`Export error: ${msg}`);
    } finally {
      setExporting(false);
    }
  };

  const handleCopyCsv = async () => {
    if (!previewCsv) return;
    try {
      const nav = globalThis.navigator as
        | { clipboard?: { writeText: (text: string) => Promise<void> } }
        | undefined;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(previewCsv);
        setCopiedMsg("CSV copied to clipboard.");
      } else {
        setCopiedMsg("Select and copy the CSV text above.");
      }
    } catch {
      setCopiedMsg("Select and copy the CSV text above.");
    }
  };

  const handleDownloadWeb = () => {
    if (!previewCsv || Platform.OS !== "web") return;
    const filename = getPhcReportFilename();
    const blob = new Blob([previewCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.card}>
        <Text style={styles.title}>PHC CSV Report Export</Text>
        <Text style={styles.subtitle}>
          Export structured patient visits, deterministic risk flags, and
          supervisor notes as a UTF-8 CSV file ({getPhcReportFilename()}).
        </Text>

        <View style={styles.toggleRow}>
          <Pressable
            testID="export-filter-all"
            onPress={() => setFilter("all")}
            style={[
              styles.filterBtn,
              filter === "all" && styles.filterBtnActive,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                filter === "all" && styles.filterTextActive,
              ]}
            >
              All Records ({records.length})
            </Text>
          </Pressable>
          <Pressable
            testID="export-filter-high"
            onPress={() => setFilter("high")}
            style={[
              styles.filterBtn,
              filter === "high" && styles.filterBtnActive,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                filter === "high" && styles.filterTextActive,
              ]}
            >
              High-Risk Only (
              {records.filter((r) => r.riskLevel === "high").length})
            </Text>
          </Pressable>
        </View>

        <Pressable
          testID="export-csv-button"
          disabled={loading || exporting || filteredRecords.length === 0}
          onPress={() => void handleExportAndShare()}
          style={({ pressed }) => [
            styles.exportBtn,
            (loading || exporting || filteredRecords.length === 0) &&
              styles.disabledBtn,
            pressed && styles.pressedBtn,
          ]}
        >
          {exporting ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : null}
          <Text style={styles.exportBtnText}>
            {exporting
              ? "Generating CSV..."
              : `Export & Share CSV Report (${filteredRecords.length})`}
          </Text>
        </Pressable>

        {statusMessage ? (
          <View style={styles.statusBox}>
            <Text style={styles.statusText}>{statusMessage}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.previewTitle}>
          Live Preview ({filteredRecords.length} records)
        </Text>

        {loading ? (
          <ActivityIndicator size="small" color="#1D4ED8" />
        ) : filteredRecords.length === 0 ? (
          <Text style={styles.emptyText}>No records match this filter.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.cell, styles.colDate, styles.th]}>
                  Date
                </Text>
                <Text style={[styles.cell, styles.colWard, styles.th]}>
                  Ward
                </Text>
                <Text style={[styles.cell, styles.colWorker, styles.th]}>
                  ASHA Worker
                </Text>
                <Text style={[styles.cell, styles.colPatient, styles.th]}>
                  Patient
                </Text>
                <Text style={[styles.cell, styles.colCategory, styles.th]}>
                  Category
                </Text>
                <Text style={[styles.cell, styles.colRisk, styles.th]}>
                  Risk Level
                </Text>
                <Text style={[styles.cell, styles.colFlags, styles.th]}>
                  Clinical Flags
                </Text>
                <Text style={[styles.cell, styles.colStatus, styles.th]}>
                  Follow-Up Status
                </Text>
                <Text style={[styles.cell, styles.colNotes, styles.th]}>
                  Supervisor Notes
                </Text>
              </View>

              {filteredRecords.map((item) => (
                <View key={item.id} style={styles.tableRow}>
                  <Text style={[styles.cell, styles.colDate]}>
                    {item.createdAt.slice(0, 10)}
                  </Text>
                  <Text style={[styles.cell, styles.colWard]}>
                    {item.wardOrVillage}
                  </Text>
                  <Text style={[styles.cell, styles.colWorker]}>
                    {item.recordedByWorkerName}
                  </Text>
                  <Text style={[styles.cell, styles.colPatient]}>
                    {item.patientName}
                  </Text>
                  <Text style={[styles.cell, styles.colCategory]}>
                    {formatCategoryName(item.category)}
                  </Text>
                  <Text
                    style={[
                      styles.cell,
                      styles.colRisk,
                      item.riskLevel === "high"
                        ? styles.riskHighText
                        : item.riskLevel === "moderate"
                          ? styles.riskModText
                          : styles.riskNormText,
                    ]}
                  >
                    {item.riskLevel.toUpperCase()}
                  </Text>
                  <Text style={[styles.cell, styles.colFlags]}>
                    {item.riskFlags.join("; ") || "—"}
                  </Text>
                  <Text style={[styles.cell, styles.colStatus]}>
                    {item.followUpStatus}
                  </Text>
                  <Text style={[styles.cell, styles.colNotes]}>
                    {item.supervisorNotes ?? "—"}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>
        )}
      </View>

      <Modal
        visible={previewCsv !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setPreviewCsv(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>CSV Export Preview</Text>
              <Pressable onPress={() => setPreviewCsv(null)}>
                <Text style={styles.modalClose}>Close</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.modalScroll}>
              <Text selectable style={styles.csvCode}>
                {previewCsv}
              </Text>
            </ScrollView>
            {copiedMsg ? (
              <Text style={styles.copiedText}>{copiedMsg}</Text>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => void handleCopyCsv()}
                style={styles.modalBtn}
              >
                <Text style={styles.modalBtnText}>Copy CSV</Text>
              </Pressable>
              {Platform.OS === "web" ? (
                <Pressable
                  onPress={handleDownloadWeb}
                  style={[styles.modalBtn, styles.modalBtnPrimary]}
                >
                  <Text style={styles.modalBtnText}>Download .csv</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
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
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  subtitle: {
    fontSize: 13,
    color: "#475569",
    lineHeight: 19,
  },
  toggleRow: {
    flexDirection: "row",
    gap: 8,
  },
  filterBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
  },
  filterBtnActive: {
    backgroundColor: "#1D4ED8",
    borderColor: "#1D4ED8",
  },
  filterText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  exportBtn: {
    backgroundColor: "#1D4ED8",
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  exportBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  disabledBtn: {
    opacity: 0.55,
  },
  pressedBtn: {
    opacity: 0.85,
  },
  statusBox: {
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 8,
    padding: 10,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1E3A8A",
  },
  previewTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  emptyText: {
    fontSize: 13,
    color: "#64748B",
  },
  table: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#F8FAFC",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  cell: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: "#1E293B",
  },
  th: {
    fontWeight: "800",
    color: "#0F172A",
  },
  colDate: { width: 96 },
  colWard: { width: 125 },
  colWorker: { width: 115 },
  colPatient: { width: 140 },
  colCategory: { width: 125 },
  colRisk: { width: 90, fontWeight: "800" },
  colFlags: { width: 220 },
  colStatus: { width: 125 },
  colNotes: { width: 180 },
  riskHighText: { color: "#DC2626" },
  riskModText: { color: "#D97706" },
  riskNormText: { color: "#059669" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    maxHeight: "80%",
    gap: 10,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  modalClose: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1D4ED8",
  },
  modalScroll: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 10,
    maxHeight: 280,
  },
  csvCode: {
    fontSize: 12,
    color: "#0F172A",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  copiedText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#047857",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
  },
  modalBtn: {
    flex: 1,
    backgroundColor: "#334155",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  modalBtnPrimary: {
    backgroundColor: "#1D4ED8",
  },
  modalBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
});
