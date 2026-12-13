import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RiskBanner } from "@/components/RiskBanner";
import { VisitConfirmationCard } from "@/components/VisitConfirmationCard";
import { VoiceDictationRecorder } from "@/components/VoiceDictationRecorder";
import { ASHA_WORKER_PROFILE } from "@/context/RoleContext";
import { insertVisitRecord } from "@/db/database";
import { evaluateRiskRules } from "@/domain/riskEngine";
import type { ExtractionSource, VisitRecord } from "@/domain/types";
import type { FinalTranscriptPayload } from "@/services/geminiLiveTranscribe";
import {
  extractStructuredVisit,
  parseVisitNoteLocally,
  SAMPLE_NOTES,
  type SampleNote,
} from "@/services/geminiStructuredExtract";

export default function RecordVisitScreen() {
  const router = useRouter();
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(
    SAMPLE_NOTES[0].id,
  );
  const [noteText, setNoteText] = useState<string>(SAMPLE_NOTES[0].text);
  const [record, setRecord] = useState<VisitRecord | null>(() =>
    parseVisitNoteLocally(SAMPLE_NOTES[0].text),
  );
  const [source, setSource] = useState<ExtractionSource>("fallback");
  const [warning, setWarning] = useState<string | undefined>(undefined);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const runExtraction = useCallback(async (text: string) => {
    setIsExtracting(true);
    setSavedBanner(null);
    try {
      const result = await extractStructuredVisit(text);
      setRecord(result.record);
      setSource(result.source);
      setWarning(result.warning);
    } finally {
      setIsExtracting(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return;
    }
    void extractStructuredVisit(SAMPLE_NOTES[0].text).then((result) => {
      if (!active) {
        return;
      }
      setRecord(result.record);
      setSource(result.source);
      setWarning(result.warning);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectSample = (sample: SampleNote) => {
    setSelectedSampleId(sample.id);
    setNoteText(sample.text);
    void runExtraction(sample.text);
  };

  const handleTranscriptFinalized = useCallback(
    (payload: FinalTranscriptPayload) => {
      setSelectedSampleId(null);
      setNoteText(payload.text);
      void runExtraction(payload.text);
    },
    [runExtraction],
  );

  const handleChangeRecord = (updated: VisitRecord) => {
    setSavedBanner(null);
    const risk = evaluateRiskRules(updated);
    setRecord({
      ...updated,
      riskLevel: risk.riskLevel,
      riskFlags: risk.riskFlags,
      recommendedAction: risk.recommendedAction,
    });
  };

  const handleSaveToLogbook = async () => {
    if (!record || isSaving) {
      return;
    }
    setIsSaving(true);
    try {
      const uniqueId = record.id.startsWith("draft-")
        ? `visit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        : record.id;

      const toPersist: VisitRecord = {
        ...record,
        id: uniqueId,
        createdAt: new Date().toISOString(),
        recordedByWorkerId: ASHA_WORKER_PROFILE.id,
        recordedByWorkerName: ASHA_WORKER_PROFILE.name,
        wardOrVillage: ASHA_WORKER_PROFILE.ward,
        followUpStatus: "pending",
      };

      const saved = await insertVisitRecord(toPersist);
      setRecord(saved);
      setSavedBanner(
        `Saved "${saved.patientName}" (${saved.riskLevel.toUpperCase()} risk) to SQLite logbook.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setWarning(`Failed to save visit to SQLite: ${msg}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <VoiceDictationRecorder
            onTranscriptFinalized={handleTranscriptFinalized}
          />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Quick Sample Notes (6)</Text>
            <View style={styles.chipGrid}>
              {SAMPLE_NOTES.map((sample) => {
                const active = selectedSampleId === sample.id;
                return (
                  <Pressable
                    key={sample.id}
                    testID={`sample-chip-${sample.id}`}
                    onPress={() => handleSelectSample(sample)}
                    style={[styles.sampleChip, active && styles.sampleChipActive]}
                  >
                    <View style={styles.chipTopRow}>
                      <Text
                        style={[
                          styles.chipLang,
                          active && styles.chipLangActive,
                        ]}
                      >
                        {sample.languageBadge}
                      </Text>
                      <View
                        style={[
                          styles.hintDot,
                          sample.expectedRiskHint === "high"
                            ? styles.hintHigh
                            : styles.hintNormal,
                        ]}
                      />
                    </View>
                    <Text
                      style={[
                        styles.chipLabel,
                        active && styles.chipLabelActive,
                      ]}
                    >
                      {sample.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Home-Visit Transcript</Text>
            <TextInput
              testID="note-input"
              style={styles.noteInput}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              value={noteText}
              placeholder="Enter Marathi, Hindi, English, or code-mixed visit note..."
              placeholderTextColor="#94A3B8"
              onChangeText={(text) => {
                setSelectedSampleId(null);
                setNoteText(text);
              }}
            />
            <Pressable
              testID="extract-button"
              disabled={isExtracting || !noteText.trim()}
              onPress={() => void runExtraction(noteText)}
              style={({ pressed }) => [
                styles.extractButton,
                (isExtracting || !noteText.trim()) && styles.disabledBtn,
                pressed && styles.pressedBtn,
              ]}
            >
              {isExtracting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : null}
              <Text style={styles.extractButtonText}>
                {isExtracting ? "Extracting..." : "Extract & Assess Risk"}
              </Text>
            </Pressable>
          </View>

          {record ? (
            <>
              <RiskBanner
                riskLevel={record.riskLevel}
                riskFlags={record.riskFlags}
                recommendedAction={record.recommendedAction}
              />

              <VisitConfirmationCard
                key={record.id}
                record={record}
                extractionSource={source}
                warning={warning}
                onChangeRecord={handleChangeRecord}
              />

              {savedBanner ? (
                <View testID="save-confirmation-banner" style={styles.savedCard}>
                  <Text style={styles.savedTitle}>✓ {savedBanner}</Text>
                  <View style={styles.savedActions}>
                    <Pressable
                      onPress={() => router.push("/(asha)/alerts")}
                      style={styles.savedLinkBtn}
                    >
                      <Text style={styles.savedLinkText}>View Alerts</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push("/(asha)/logbook")}
                      style={styles.savedLinkBtn}
                    >
                      <Text style={styles.savedLinkText}>Open Logbook</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              <Pressable
                testID="save-visit-button"
                disabled={isSaving}
                onPress={() => void handleSaveToLogbook()}
                style={({ pressed }) => [
                  styles.saveButton,
                  isSaving && styles.disabledBtn,
                  pressed && styles.pressedBtn,
                ]}
              >
                {isSaving ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : null}
                <Text style={styles.saveButtonText}>
                  {isSaving ? "Saving..." : "Save Visit to Logbook"}
                </Text>
              </Pressable>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F1F5F9",
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  chipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  sampleChip: {
    width: "48.5%",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  sampleChipActive: {
    backgroundColor: "#F0FDFA",
    borderColor: "#0F766E",
    borderWidth: 2,
  },
  chipTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chipLang: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.5,
  },
  chipLangActive: {
    color: "#0F766E",
  },
  hintDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  hintHigh: {
    backgroundColor: "#DC2626",
  },
  hintNormal: {
    backgroundColor: "#059669",
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1E293B",
  },
  chipLabelActive: {
    color: "#0F766E",
  },
  noteInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    padding: 12,
    minHeight: 96,
    fontSize: 15,
    lineHeight: 22,
    color: "#0F172A",
  },
  extractButton: {
    backgroundColor: "#0F766E",
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveButton: {
    backgroundColor: "#047857",
    borderRadius: 12,
    paddingVertical: 15,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  disabledBtn: {
    opacity: 0.55,
  },
  pressedBtn: {
    opacity: 0.85,
  },
  extractButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  savedCard: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1.5,
    borderColor: "#059669",
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  savedTitle: {
    color: "#065F46",
    fontSize: 14,
    fontWeight: "700",
  },
  savedActions: {
    flexDirection: "row",
    gap: 10,
  },
  savedLinkBtn: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#059669",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  savedLinkText: {
    color: "#047857",
    fontSize: 13,
    fontWeight: "700",
  },
});
