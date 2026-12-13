import { evaluateRiskRules } from "@/domain/riskEngine";
import type { VisitRecord } from "@/domain/types";

type SeedDraft = Omit<
  VisitRecord,
  "riskLevel" | "riskFlags" | "recommendedAction"
>;

function buildSeedRecord(draft: SeedDraft): VisitRecord {
  const risk = evaluateRiskRules(draft);
  return {
    ...draft,
    riskLevel: risk.riskLevel,
    riskFlags: risk.riskFlags,
    recommendedAction: risk.recommendedAction,
  };
}

const nowMs = Date.now();
const hoursAgo = (h: number) => new Date(nowMs - h * 3600 * 1000).toISOString();

export const SEED_VISIT_RECORDS: VisitRecord[] = [
  // 1. High Risk — Marathi+EN ANC Pre-eclampsia + Moderate Anemia + Danger Signs (Ward 4)
  buildSeedRecord({
    id: "seed-visit-01",
    createdAt: hoursAgo(1),
    recordedByWorkerId: "asha-01",
    recordedByWorkerName: "Sunita Patil",
    wardOrVillage: "Ward 4 - Kalwa",
    patientName: "मीरा जाधव",
    patientAge: 26,
    category: "pregnancy",
    detectedLanguages: ["mr", "en"],
    rawTranscript:
      "आज मीरा जाधव, वय २६, सातवा महिना ANC तपासणी केली. BP 152/96 आहे, Hb 8.4 आणि तीव्र डोकेदुखी व पायावर सूज आहे.",
    pregnancy: {
      trimester: 3,
      ancVisitNumber: 3,
      hemoglobin: 8.4,
      symptoms: ["तीव्र डोकेदुखी", "पायावर सूज"],
    },
    vaccination: null,
    vitals: {
      bpSystolic: 152,
      bpDiastolic: 96,
      temperatureF: null,
      spo2: null,
      pulse: 92,
    },
    followUpStatus: "pending",
    supervisorNotes: null,
  }),

  // 2. High Risk — Marathi+EN Childhood AEFI Vaccination (Ward 4)
  buildSeedRecord({
    id: "seed-visit-02",
    createdAt: hoursAgo(2),
    recordedByWorkerId: "asha-01",
    recordedByWorkerName: "Sunita Patil",
    wardOrVillage: "Ward 4 - Kalwa",
    patientName: "आरव पाटील",
    patientAge: null,
    category: "vaccination",
    detectedLanguages: ["mr", "en"],
    rawTranscript:
      "बाळ आरव पाटील, 14 weeks, Pentavalent 3 आणि OPV 3 दिली. लसीकरणानंतर खूप ताप 102.6 F आणि सतत रडणे चालू आहे.",
    pregnancy: null,
    vaccination: {
      childName: "आरव पाटील",
      childAgeMonths: 3.2,
      vaccinesGiven: ["Pentavalent 3", "OPV 3"],
      nextDueDate: "9 months (MR 1)",
      adverseReaction: true,
      reactionNotes: "लसीकरणानंतर खूप ताप 102.6 F आणि सतत रडणे चालू आहे.",
    },
    vitals: {
      bpSystolic: null,
      bpDiastolic: null,
      temperatureF: 102.6,
      spo2: null,
      pulse: 138,
    },
    followUpStatus: "pending",
    supervisorNotes: null,
  }),

  // 3. High Risk — EN+MR Acute Vitals SpO2 < 94% (Ward 5)
  buildSeedRecord({
    id: "seed-visit-03",
    createdAt: hoursAgo(3),
    recordedByWorkerId: "asha-01",
    recordedByWorkerName: "Sunita Patil",
    wardOrVillage: "Ward 5 - Kalwa",
    patientName: "Ramesh Shinde",
    patientAge: 62,
    category: "general_vitals",
    detectedLanguages: ["en", "mr"],
    rawTranscript:
      "Home visit for Ramesh Shinde, age 62. Complaining of breathlessness. SpO2 91%, Pulse 112, Temp 100.4 F, BP 148/92.",
    pregnancy: null,
    vaccination: null,
    vitals: {
      bpSystolic: 148,
      bpDiastolic: 92,
      temperatureF: 100.4,
      spo2: 91,
      pulse: 112,
    },
    followUpStatus: "pending",
    supervisorNotes: null,
  }),

  // 4. Moderate Risk — Marathi+EN ANC Moderate Anemia Hb 8.6 (Ward 5)
  buildSeedRecord({
    id: "seed-visit-04",
    createdAt: hoursAgo(5),
    recordedByWorkerId: "asha-01",
    recordedByWorkerName: "Sunita Patil",
    wardOrVillage: "Ward 5 - Kalwa",
    patientName: "लक्ष्मी कांबळे",
    patientAge: 23,
    category: "pregnancy",
    detectedLanguages: ["mr", "en"],
    rawTranscript:
      "लक्ष्मी कांबळे, वय 23, पाचवा महिना ANC तपासणी. BP 116/74 आहे, Hb 8.6. थकवा जाणवत आहे, IFA गोळ्या दिल्या.",
    pregnancy: {
      trimester: 2,
      ancVisitNumber: 2,
      hemoglobin: 8.6,
      symptoms: ["fatigue"],
    },
    vaccination: null,
    vitals: {
      bpSystolic: 116,
      bpDiastolic: 74,
      temperatureF: 98.4,
      spo2: 98,
      pulse: 86,
    },
    followUpStatus: "pending",
    supervisorNotes: null,
  }),

  // 5. Moderate Risk — Hindi+EN ANC Moderate Anemia Hb 9.1 (Ward 4)
  buildSeedRecord({
    id: "seed-visit-05",
    createdAt: hoursAgo(8),
    recordedByWorkerId: "asha-01",
    recordedByWorkerName: "Sunita Patil",
    wardOrVillage: "Ward 4 - Kalwa",
    patientName: "पूजा शर्मा",
    patientAge: 27,
    category: "pregnancy",
    detectedLanguages: ["hi", "en"],
    rawTranscript:
      "पूजा शर्मा, उम्र 27, तीसरा तिमाही ANC विजिट. BP 122/78 है, Hb 9.1 है. आयरन की गोली और आहार सलाह दी।",
    pregnancy: {
      trimester: 3,
      ancVisitNumber: 3,
      hemoglobin: 9.1,
      symptoms: [],
    },
    vaccination: null,
    vitals: {
      bpSystolic: 122,
      bpDiastolic: 78,
      temperatureF: 98.6,
      spo2: 98,
      pulse: 82,
    },
    followUpStatus: "pending",
    supervisorNotes: null,
  }),

  // 6. Normal — Hindi+EN Normal ANC (Ward 4)
  buildSeedRecord({
    id: "seed-visit-06",
    createdAt: hoursAgo(12),
    recordedByWorkerId: "asha-01",
    recordedByWorkerName: "Sunita Patil",
    wardOrVillage: "Ward 4 - Kalwa",
    patientName: "सुनीता देवी",
    patientAge: 24,
    category: "pregnancy",
    detectedLanguages: ["hi", "en"],
    rawTranscript:
      "सुनीता देवी, उम्र 24, दूसरा तिमाही ANC विजिट। BP 118/76, Hb 11.2, कोई तकलीफ नहीं, IFA की गोलियां दीं।",
    pregnancy: {
      trimester: 2,
      ancVisitNumber: 2,
      hemoglobin: 11.2,
      symptoms: [],
    },
    vaccination: null,
    vitals: {
      bpSystolic: 118,
      bpDiastolic: 76,
      temperatureF: 98.4,
      spo2: 99,
      pulse: 78,
    },
    followUpStatus: "followed_up",
    supervisorNotes: null,
  }),

  // 7. Normal — Hindi+EN Routine Vaccination (Ward 5)
  buildSeedRecord({
    id: "seed-visit-07",
    createdAt: hoursAgo(18),
    recordedByWorkerId: "asha-01",
    recordedByWorkerName: "Sunita Patil",
    wardOrVillage: "Ward 5 - Kalwa",
    patientName: "रवि कुमार का बच्चा",
    patientAge: null,
    category: "vaccination",
    detectedLanguages: ["hi", "en"],
    rawTranscript:
      "रवि कुमार का बच्चा, 9 महीने का, MR पहला डोज और Vitamin A दिया। अगली विजिट 16 महीने पर।",
    pregnancy: null,
    vaccination: {
      childName: "रवि कुमार का बच्चा",
      childAgeMonths: 9,
      vaccinesGiven: ["MR 1", "Vitamin A"],
      nextDueDate: "16 महीने पर",
      adverseReaction: false,
      reactionNotes: null,
    },
    vitals: null,
    followUpStatus: "followed_up",
    supervisorNotes: null,
  }),

  // 8. Normal — Marathi+HI+EN Normal Vitals (Ward 5)
  buildSeedRecord({
    id: "seed-visit-08",
    createdAt: hoursAgo(24),
    recordedByWorkerId: "asha-01",
    recordedByWorkerName: "Sunita Patil",
    wardOrVillage: "Ward 5 - Kalwa",
    patientName: "कविता बाई",
    patientAge: 45,
    category: "general_vitals",
    detectedLanguages: ["mr", "en"],
    rawTranscript:
      "कविता बाई, वय 45, सामान्य तपासणी. BP 124/80, तापमान 98.6 F, SpO2 98%. सर्व नॉर्मल आहे.",
    pregnancy: null,
    vaccination: null,
    vitals: {
      bpSystolic: 124,
      bpDiastolic: 80,
      temperatureF: 98.6,
      spo2: 98,
      pulse: 76,
    },
    followUpStatus: "followed_up",
    supervisorNotes: null,
  }),
];
