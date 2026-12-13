import { evaluateRiskRules } from "@/domain/riskEngine";
import type { VisitRecord } from "@/domain/types";
import {
  extractStructuredVisit,
  parseVisitNoteLocally,
  SAMPLE_NOTES,
} from "@/services/geminiStructuredExtract";

function makePregnancyDraft(overrides: Partial<VisitRecord> = {}): Partial<VisitRecord> {
  return {
    category: "pregnancy",
    pregnancy: {
      trimester: 2,
      ancVisitNumber: 2,
      hemoglobin: 11.2,
      symptoms: [],
    },
    vitals: {
      bpSystolic: 118,
      bpDiastolic: 76,
      temperatureF: 98.6,
      spo2: 98,
      pulse: 80,
    },
    ...overrides,
  };
}

describe("evaluateRiskRules — deterministic clinical thresholds", () => {
  describe("Pregnancy Hypertension (BP >= 140/90)", () => {
    it("treats BP 139/89 in pregnancy as normal", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          vitals: {
            bpSystolic: 139,
            bpDiastolic: 89,
            temperatureF: 98.6,
            spo2: 98,
            pulse: 80,
          },
        }),
      );
      expect(res.riskLevel).toBe("normal");
      expect(res.riskFlags).toEqual([]);
      expect(res.recommendedAction).toBe(
        "Routine home visit follow-up per schedule.",
      );
    });

    it("flags BP 140/89 in pregnancy as high risk", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          vitals: {
            bpSystolic: 140,
            bpDiastolic: 89,
            temperatureF: 98.6,
            spo2: 98,
            pulse: 80,
          },
        }),
      );
      expect(res.riskLevel).toBe("high");
      expect(res.riskFlags).toContain("High BP in Pregnancy (Pre-eclampsia Risk)");
    });

    it("flags BP 139/90 in pregnancy as high risk", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          vitals: {
            bpSystolic: 139,
            bpDiastolic: 90,
            temperatureF: 98.6,
            spo2: 98,
            pulse: 80,
          },
        }),
      );
      expect(res.riskLevel).toBe("high");
      expect(res.riskFlags).toContain("High BP in Pregnancy (Pre-eclampsia Risk)");
    });

    it("flags BP 140/90 in pregnancy as high risk", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          vitals: {
            bpSystolic: 140,
            bpDiastolic: 90,
            temperatureF: 98.6,
            spo2: 98,
            pulse: 80,
          },
        }),
      );
      expect(res.riskLevel).toBe("high");
      expect(res.riskFlags).toContain("High BP in Pregnancy (Pre-eclampsia Risk)");
    });

    it("does not trigger pregnancy hypertension for non-pregnancy BP 148/92", () => {
      const res = evaluateRiskRules({
        category: "general_vitals",
        vitals: {
          bpSystolic: 148,
          bpDiastolic: 92,
          temperatureF: 98.6,
          spo2: 98,
          pulse: 84,
        },
      });
      expect(res.riskLevel).toBe("normal");
      expect(res.riskFlags).toEqual([]);
    });
  });

  describe("Hemoglobin thresholds (6.9 vs 7.0 vs 9.9 vs 10.0)", () => {
    it("flags Hb 6.9 as Severe Anemia (High)", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          pregnancy: {
            trimester: 2,
            ancVisitNumber: 2,
            hemoglobin: 6.9,
            symptoms: [],
          },
        }),
      );
      expect(res.riskLevel).toBe("high");
      expect(res.riskFlags).toContain("Severe Anemia (Hb < 7.0 g/dL)");
    });

    it("flags Hb 7.0 in pregnancy as Moderate Anemia (Moderate)", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          pregnancy: {
            trimester: 2,
            ancVisitNumber: 2,
            hemoglobin: 7.0,
            symptoms: [],
          },
        }),
      );
      expect(res.riskLevel).toBe("moderate");
      expect(res.riskFlags).toContain(
        "Moderate Anemia in Pregnancy (Hb 7.0-9.9 g/dL)",
      );
    });

    it("flags Hb 9.9 in pregnancy as Moderate Anemia (Moderate)", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          pregnancy: {
            trimester: 2,
            ancVisitNumber: 2,
            hemoglobin: 9.9,
            symptoms: [],
          },
        }),
      );
      expect(res.riskLevel).toBe("moderate");
      expect(res.riskFlags).toContain(
        "Moderate Anemia in Pregnancy (Hb 7.0-9.9 g/dL)",
      );
    });

    it("treats Hb 10.0 in pregnancy as normal", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          pregnancy: {
            trimester: 2,
            ancVisitNumber: 2,
            hemoglobin: 10.0,
            symptoms: [],
          },
        }),
      );
      expect(res.riskLevel).toBe("normal");
      expect(res.riskFlags).toEqual([]);
    });

    it("does not treat null hemoglobin as 0 (no false anemia)", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          pregnancy: {
            trimester: 2,
            ancVisitNumber: 2,
            hemoglobin: null,
            symptoms: [],
          },
        }),
      );
      expect(res.riskLevel).toBe("normal");
      expect(res.riskFlags).toEqual([]);
    });
  });

  describe("Acute Vitals thresholds (SpO2 93 vs 94, Temp 101.9 vs 102.0, SBP 159 vs 160)", () => {
    it("flags SpO2 93 as high risk", () => {
      const res = evaluateRiskRules({
        category: "general_vitals",
        vitals: {
          bpSystolic: 120,
          bpDiastolic: 80,
          temperatureF: 98.6,
          spo2: 93,
          pulse: 80,
        },
      });
      expect(res.riskLevel).toBe("high");
      expect(res.riskFlags).toContain("Critical Vital Sign Threshold Exceeded");
    });

    it("treats SpO2 94 as normal", () => {
      const res = evaluateRiskRules({
        category: "general_vitals",
        vitals: {
          bpSystolic: 120,
          bpDiastolic: 80,
          temperatureF: 98.6,
          spo2: 94,
          pulse: 80,
        },
      });
      expect(res.riskLevel).toBe("normal");
      expect(res.riskFlags).toEqual([]);
    });

    it("treats Temp 101.9 as normal and Temp 102.0 as high risk", () => {
      const normalRes = evaluateRiskRules({
        category: "general_vitals",
        vitals: {
          bpSystolic: 120,
          bpDiastolic: 80,
          temperatureF: 101.9,
          spo2: 98,
          pulse: 88,
        },
      });
      expect(normalRes.riskLevel).toBe("normal");

      const highRes = evaluateRiskRules({
        category: "general_vitals",
        vitals: {
          bpSystolic: 120,
          bpDiastolic: 80,
          temperatureF: 102.0,
          spo2: 98,
          pulse: 88,
        },
      });
      expect(highRes.riskLevel).toBe("high");
      expect(highRes.riskFlags).toContain(
        "Critical Vital Sign Threshold Exceeded",
      );
    });

    it("treats SBP 159 as normal (non-pregnancy) and SBP 160 as high risk", () => {
      const normalRes = evaluateRiskRules({
        category: "general_vitals",
        vitals: {
          bpSystolic: 159,
          bpDiastolic: 85,
          temperatureF: 98.6,
          spo2: 98,
          pulse: 80,
        },
      });
      expect(normalRes.riskLevel).toBe("normal");

      const highRes = evaluateRiskRules({
        category: "general_vitals",
        vitals: {
          bpSystolic: 160,
          bpDiastolic: 85,
          temperatureF: 98.6,
          spo2: 98,
          pulse: 80,
        },
      });
      expect(highRes.riskLevel).toBe("high");
      expect(highRes.riskFlags).toContain(
        "Critical Vital Sign Threshold Exceeded",
      );
    });

    it("does not treat null SpO2 as 0", () => {
      const res = evaluateRiskRules({
        category: "general_vitals",
        vitals: {
          bpSystolic: 120,
          bpDiastolic: 80,
          temperatureF: 98.6,
          spo2: null,
          pulse: 80,
        },
      });
      expect(res.riskLevel).toBe("normal");
    });
  });

  describe("Maternal Danger Signs (Marathi, Hindi, English)", () => {
    it.each([
      "तीव्र डोकेदुखी",
      "पायावर सूज",
      "रक्तस्त्राव",
      "चक्कर",
      "खून",
      "सिरदर्द",
      "Blurred Vision",
      "Reduced fetal movement",
      "convulsions",
      "bleeding",
    ])("flags maternal danger keyword '%s' as high risk", (symptom) => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          pregnancy: {
            trimester: 3,
            ancVisitNumber: 3,
            hemoglobin: 11.5,
            symptoms: [symptom],
          },
        }),
      );
      expect(res.riskLevel).toBe("high");
      expect(res.riskFlags).toContain("Maternal Danger Sign Reported");
    });

    it("keeps high risk when both moderate anemia and danger signs trigger", () => {
      const res = evaluateRiskRules(
        makePregnancyDraft({
          pregnancy: {
            trimester: 3,
            ancVisitNumber: 3,
            hemoglobin: 8.4,
            symptoms: ["डोकेदुखी"],
          },
        }),
      );
      expect(res.riskLevel).toBe("high");
      expect(res.riskFlags).toEqual([
        "Moderate Anemia in Pregnancy (Hb 7.0-9.9 g/dL)",
        "Maternal Danger Sign Reported",
      ]);
    });
  });

  describe("Childhood AEFI", () => {
    it("flags adverseReaction = true as high risk", () => {
      const res = evaluateRiskRules({
        category: "vaccination",
        vaccination: {
          childName: "आरव पाटील",
          childAgeMonths: 3.2,
          vaccinesGiven: ["Pentavalent 3", "OPV 3"],
          nextDueDate: null,
          adverseReaction: true,
          reactionNotes: "High fever and incessant crying",
        },
      });
      expect(res.riskLevel).toBe("high");
      expect(res.riskFlags).toContain(
        "Adverse Event Following Immunization (AEFI)",
      );
    });

    it("treats adverseReaction = false with normal vitals as normal", () => {
      const res = evaluateRiskRules({
        category: "vaccination",
        vaccination: {
          childName: "रवि कुमार का बच्चा",
          childAgeMonths: 9,
          vaccinesGiven: ["MR 1", "Vitamin A"],
          nextDueDate: "16 महीने पर",
          adverseReaction: false,
          reactionNotes: null,
        },
      });
      expect(res.riskLevel).toBe("normal");
      expect(res.riskFlags).toEqual([]);
    });
  });
});

describe("Local trilingual fallback parser across all 6 Stage 1 sample notes", () => {
  const originalKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

  beforeEach(() => {
    delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  });

  afterAll(() => {
    if (originalKey !== undefined) {
      process.env.EXPO_PUBLIC_GEMINI_API_KEY = originalKey;
    }
  });

  it("extracts Sample 1 (Marathi High-Risk ANC) accurately", async () => {
    const result = await extractStructuredVisit(SAMPLE_NOTES[0].text);
    expect(result.source).toBe("fallback");
    expect(result.record.category).toBe("pregnancy");
    expect(result.record.patientName).toContain("मीरा जाधव");
    expect(result.record.patientAge).toBe(26);
    expect(result.record.vitals?.bpSystolic).toBe(152);
    expect(result.record.vitals?.bpDiastolic).toBe(96);
    expect(result.record.pregnancy?.trimester).toBe(3);
    expect(result.record.pregnancy?.hemoglobin).toBe(8.4);
    expect(result.record.riskLevel).toBe("high");
    expect(result.record.riskFlags).toEqual(
      expect.arrayContaining([
        "High BP in Pregnancy (Pre-eclampsia Risk)",
        "Moderate Anemia in Pregnancy (Hb 7.0-9.9 g/dL)",
        "Maternal Danger Sign Reported",
      ]),
    );
  });

  it("extracts Sample 2 (Hindi Normal ANC) accurately", () => {
    const record = parseVisitNoteLocally(SAMPLE_NOTES[1].text);
    expect(record.category).toBe("pregnancy");
    expect(record.patientName).toContain("सुनीता देवी");
    expect(record.patientAge).toBe(24);
    expect(record.pregnancy?.trimester).toBe(2);
    expect(record.vitals?.bpSystolic).toBe(118);
    expect(record.vitals?.bpDiastolic).toBe(76);
    expect(record.pregnancy?.hemoglobin).toBe(11.2);
    expect(record.riskLevel).toBe("normal");
  });

  it("extracts Sample 3 (Marathi/EN AEFI Vaccination) accurately", () => {
    const record = parseVisitNoteLocally(SAMPLE_NOTES[2].text);
    expect(record.category).toBe("vaccination");
    expect(record.vaccination?.vaccinesGiven).toEqual(
      expect.arrayContaining(["Pentavalent 3", "OPV 3"]),
    );
    expect(record.vaccination?.adverseReaction).toBe(true);
    expect(record.vitals?.temperatureF).toBe(102.6);
    expect(record.riskLevel).toBe("high");
    expect(record.riskFlags).toEqual(
      expect.arrayContaining([
        "Critical Vital Sign Threshold Exceeded",
        "Adverse Event Following Immunization (AEFI)",
      ]),
    );
  });

  it("extracts Sample 4 (Hindi Routine Vaccination) accurately", () => {
    const record = parseVisitNoteLocally(SAMPLE_NOTES[3].text);
    expect(record.category).toBe("vaccination");
    expect(record.vaccination?.childAgeMonths).toBe(9);
    expect(record.vaccination?.vaccinesGiven).toEqual(
      expect.arrayContaining(["MR 1", "Vitamin A"]),
    );
    expect(record.vaccination?.adverseReaction).toBe(false);
    expect(record.riskLevel).toBe("normal");
  });

  it("extracts Sample 5 (English/Marathi Acute Vitals) accurately", () => {
    const record = parseVisitNoteLocally(SAMPLE_NOTES[4].text);
    expect(record.category).toBe("general_vitals");
    expect(record.patientName).toBe("Ramesh Shinde");
    expect(record.patientAge).toBe(62);
    expect(record.vitals?.spo2).toBe(91);
    expect(record.vitals?.pulse).toBe(112);
    expect(record.vitals?.temperatureF).toBe(100.4);
    expect(record.vitals?.bpSystolic).toBe(148);
    expect(record.vitals?.bpDiastolic).toBe(92);
    expect(record.riskLevel).toBe("high");
    expect(record.riskFlags).toContain("Critical Vital Sign Threshold Exceeded");
  });

  it("extracts Sample 6 (Marathi/Hindi Normal Vitals) accurately", () => {
    const record = parseVisitNoteLocally(SAMPLE_NOTES[5].text);
    expect(record.category).toBe("general_vitals");
    expect(record.patientName).toContain("कविता बाई");
    expect(record.patientAge).toBe(45);
    expect(record.vitals?.bpSystolic).toBe(124);
    expect(record.vitals?.bpDiastolic).toBe(80);
    expect(record.vitals?.temperatureF).toBe(98.6);
    expect(record.vitals?.spo2).toBe(98);
    expect(record.riskLevel).toBe("normal");
  });
});
