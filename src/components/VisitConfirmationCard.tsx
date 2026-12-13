import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import type {
  ExtractionSource,
  PregnancyDetails,
  VaccinationDetails,
  VisitCategory,
  VisitRecord,
  VitalsDetails,
} from "@/domain/types";

interface VisitConfirmationCardProps {
  record: VisitRecord;
  extractionSource: ExtractionSource;
  warning?: string;
  onChangeRecord: (updated: VisitRecord) => void;
}

const CATEGORIES: { key: VisitCategory; label: string }[] = [
  { key: "pregnancy", label: "Pregnancy (ANC)" },
  { key: "vaccination", label: "Vaccination" },
  { key: "general_vitals", label: "General Vitals" },
];

const EMPTY_VITALS: VitalsDetails = {
  bpSystolic: null,
  bpDiastolic: null,
  temperatureF: null,
  spo2: null,
  pulse: null,
};

const EMPTY_PREGNANCY: PregnancyDetails = {
  trimester: null,
  ancVisitNumber: null,
  hemoglobin: null,
  symptoms: [],
};

const EMPTY_VACCINATION: VaccinationDetails = {
  childName: "",
  childAgeMonths: null,
  vaccinesGiven: [],
  nextDueDate: null,
  adverseReaction: false,
  reactionNotes: null,
};

function numToText(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function parseNumericInput(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function splitCommaList(text: string): string[] {
  return text
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

interface NumericFieldProps {
  label: string;
  value: number | null | undefined;
  placeholder?: string;
  onChangeNumber: (value: number | null) => void;
}

function NumericField({
  label,
  value,
  placeholder = "--",
  onChangeNumber,
}: NumericFieldProps) {
  const [text, setText] = useState<string>(numToText(value));

  return (
    <View style={styles.halfField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        keyboardType="decimal-pad"
        value={text}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        onChangeText={(next) => {
          setText(next);
          onChangeNumber(parseNumericInput(next));
        }}
      />
    </View>
  );
}

export function VisitConfirmationCard({
  record,
  extractionSource,
  warning,
  onChangeRecord,
}: VisitConfirmationCardProps) {
  const vitals = record.vitals ?? EMPTY_VITALS;
  const pregnancy = record.pregnancy ?? EMPTY_PREGNANCY;
  const vaccination = record.vaccination ?? {
    ...EMPTY_VACCINATION,
    childName: record.patientName,
  };

  const [symptomsText, setSymptomsText] = useState(
    pregnancy.symptoms.join(", "),
  );
  const [vaccinesText, setVaccinesText] = useState(
    vaccination.vaccinesGiven.join(", "),
  );

  const updateVitals = (patch: Partial<VitalsDetails>) => {
    onChangeRecord({
      ...record,
      vitals: { ...vitals, ...patch },
    });
  };

  const updatePregnancy = (patch: Partial<PregnancyDetails>) => {
    onChangeRecord({
      ...record,
      pregnancy: { ...pregnancy, ...patch },
    });
  };

  const updateVaccination = (patch: Partial<VaccinationDetails>) => {
    onChangeRecord({
      ...record,
      vaccination: { ...vaccination, ...patch },
    });
  };

  const handleSelectCategory = (category: VisitCategory) => {
    onChangeRecord({
      ...record,
      category,
      pregnancy:
        category === "pregnancy" ? record.pregnancy ?? { ...EMPTY_PREGNANCY } : record.pregnancy,
      vaccination:
        category === "vaccination"
          ? record.vaccination ?? {
              ...EMPTY_VACCINATION,
              childName: record.patientName,
            }
          : record.vaccination,
    });
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>Editable Confirmation Card</Text>
        <View
          style={[
            styles.sourcePill,
            extractionSource === "gemini"
              ? styles.sourceGemini
              : styles.sourceFallback,
          ]}
        >
          <Text style={styles.sourceText}>
            {extractionSource === "gemini" ? "Gemini 3.5 Flash-Lite" : "Offline Parser"}
          </Text>
        </View>
      </View>

      {warning ? <Text style={styles.warningText}>{warning}</Text> : null}

      <View style={styles.metaRow}>
        <Text style={styles.metaText}>
          Languages: {record.detectedLanguages.map((l) => l.toUpperCase()).join(", ")}
        </Text>
      </View>

      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>Visit Category</Text>
        <View style={styles.categoryRow}>
          {CATEGORIES.map((item) => {
            const active = record.category === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => handleSelectCategory(item.key)}
                style={[styles.categoryChip, active && styles.categoryChipActive]}
              >
                <Text
                  style={[
                    styles.categoryChipText,
                    active && styles.categoryChipTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.flexTwo}>
          <Text style={styles.fieldLabel}>Patient Name</Text>
          <TextInput
            style={styles.input}
            value={record.patientName}
            placeholder="Patient name"
            placeholderTextColor="#94A3B8"
            onChangeText={(patientName) =>
              onChangeRecord({ ...record, patientName })
            }
          />
        </View>
        <NumericField
          label="Age (yrs)"
          value={record.patientAge}
          onChangeNumber={(patientAge) =>
            onChangeRecord({ ...record, patientAge })
          }
        />
      </View>

      <Text style={styles.subsectionTitle}>Vitals</Text>
      <View style={styles.row}>
        <NumericField
          label="BP Systolic"
          value={vitals.bpSystolic}
          onChangeNumber={(bpSystolic) => updateVitals({ bpSystolic })}
        />
        <NumericField
          label="BP Diastolic"
          value={vitals.bpDiastolic}
          onChangeNumber={(bpDiastolic) => updateVitals({ bpDiastolic })}
        />
      </View>
      <View style={styles.row}>
        <NumericField
          label="Temp (°F)"
          value={vitals.temperatureF}
          onChangeNumber={(temperatureF) => updateVitals({ temperatureF })}
        />
        <NumericField
          label="SpO2 (%)"
          value={vitals.spo2}
          onChangeNumber={(spo2) => updateVitals({ spo2 })}
        />
        <NumericField
          label="Pulse (bpm)"
          value={vitals.pulse}
          onChangeNumber={(pulse) => updateVitals({ pulse })}
        />
      </View>

      {record.category === "pregnancy" ? (
        <View style={styles.subsectionBox}>
          <Text style={styles.subsectionTitle}>Pregnancy / ANC Details</Text>
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Trimester</Text>
            <View style={styles.categoryRow}>
              {([1, 2, 3, null] as const).map((t) => {
                const active = pregnancy.trimester === t;
                return (
                  <Pressable
                    key={String(t)}
                    onPress={() => updatePregnancy({ trimester: t })}
                    style={[
                      styles.smallChip,
                      active && styles.categoryChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        active && styles.categoryChipTextActive,
                      ]}
                    >
                      {t === null ? "Unknown" : `T${t}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.row}>
            <NumericField
              label="Hemoglobin (g/dL)"
              value={pregnancy.hemoglobin}
              onChangeNumber={(hemoglobin) => updatePregnancy({ hemoglobin })}
            />
            <NumericField
              label="ANC Visit #"
              value={pregnancy.ancVisitNumber}
              onChangeNumber={(ancVisitNumber) =>
                updatePregnancy({ ancVisitNumber })
              }
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>
              Symptoms (comma-separated, MR/HI/EN)
            </Text>
            <TextInput
              style={styles.input}
              value={symptomsText}
              placeholder="e.g., डोकेदुखी, सूज, bleeding"
              placeholderTextColor="#94A3B8"
              onChangeText={(next) => {
                setSymptomsText(next);
                updatePregnancy({ symptoms: splitCommaList(next) });
              }}
            />
          </View>
        </View>
      ) : null}

      {record.category === "vaccination" ? (
        <View style={styles.subsectionBox}>
          <Text style={styles.subsectionTitle}>Vaccination / UIP Details</Text>
          <View style={styles.row}>
            <View style={styles.flexTwo}>
              <Text style={styles.fieldLabel}>Child Name</Text>
              <TextInput
                style={styles.input}
                value={vaccination.childName}
                placeholder="Child name"
                placeholderTextColor="#94A3B8"
                onChangeText={(childName) => updateVaccination({ childName })}
              />
            </View>
            <NumericField
              label="Child Age (mo)"
              value={vaccination.childAgeMonths}
              onChangeNumber={(childAgeMonths) =>
                updateVaccination({ childAgeMonths })
              }
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Vaccines Given (comma-separated)</Text>
            <TextInput
              style={styles.input}
              value={vaccinesText}
              placeholder="e.g., Pentavalent 3, OPV 3"
              placeholderTextColor="#94A3B8"
              onChangeText={(next) => {
                setVaccinesText(next);
                updateVaccination({ vaccinesGiven: splitCommaList(next) });
              }}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Next Due Date / Visit</Text>
            <TextInput
              style={styles.input}
              value={vaccination.nextDueDate ?? ""}
              placeholder="e.g., 16 months"
              placeholderTextColor="#94A3B8"
              onChangeText={(next) =>
                updateVaccination({
                  nextDueDate: next.trim() ? next : null,
                })
              }
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchLabelWrap}>
              <Text style={styles.fieldLabel}>
                Adverse Reaction Following Immunization (AEFI)
              </Text>
            </View>
            <Switch
              testID="aefi-switch"
              value={vaccination.adverseReaction}
              onValueChange={(adverseReaction) =>
                updateVaccination({ adverseReaction })
              }
              trackColor={{ false: "#CBD5E1", true: "#FCA5A5" }}
              thumbColor={vaccination.adverseReaction ? "#DC2626" : "#F8FAFC"}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Reaction Notes</Text>
            <TextInput
              style={styles.input}
              value={vaccination.reactionNotes ?? ""}
              placeholder="Describe fever, crying, swelling..."
              placeholderTextColor="#94A3B8"
              onChangeText={(next) =>
                updateVaccination({
                  reactionNotes: next.trim() ? next : null,
                })
              }
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },
  sourcePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  sourceGemini: {
    backgroundColor: "#DBEAFE",
  },
  sourceFallback: {
    backgroundColor: "#F1F5F9",
  },
  sourceText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1E293B",
  },
  warningText: {
    fontSize: 12,
    color: "#B45309",
    backgroundColor: "#FFFBEB",
    padding: 8,
    borderRadius: 8,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metaText: {
    fontSize: 12,
    color: "#475569",
    fontWeight: "600",
  },
  fieldBlock: {
    gap: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: "#0F172A",
    backgroundColor: "#F8FAFC",
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  halfField: {
    flex: 1,
    gap: 4,
  },
  flexTwo: {
    flex: 2,
    gap: 4,
  },
  categoryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
  },
  smallChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
  },
  categoryChipActive: {
    backgroundColor: "#0F766E",
    borderColor: "#0F766E",
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  categoryChipTextActive: {
    color: "#FFFFFF",
  },
  subsectionBox: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 12,
    gap: 10,
  },
  subsectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 4,
  },
  switchLabelWrap: {
    flex: 1,
  },
});
