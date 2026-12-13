import type { RiskEvaluationResult, RiskLevel, VisitRecord } from "./types";

export const MATERNAL_DANGER_KEYWORDS: readonly string[] = [
  "bleeding",
  "blurred vision",
  "severe headache",
  "swelling",
  "edema",
  "reduced fetal movement",
  "convulsions",
  "रक्तस्त्राव",
  "डोकेदुखी",
  "सूज",
  "चक्कर",
  "खून",
  "सिरदर्द",
];

const RISK_PRIORITY: Record<RiskLevel, number> = {
  normal: 0,
  moderate: 1,
  high: 2,
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function escalateRisk(current: RiskLevel, candidate: RiskLevel): RiskLevel {
  return RISK_PRIORITY[candidate] > RISK_PRIORITY[current] ? candidate : current;
}

function hasMaternalDangerSymptom(symptoms: string[] | undefined | null): boolean {
  if (!Array.isArray(symptoms) || symptoms.length === 0) {
    return false;
  }

  return symptoms.some((symptom) => {
    if (typeof symptom !== "string") {
      return false;
    }
    const normalized = symptom.trim().toLowerCase();
    if (!normalized) {
      return false;
    }
    return MATERNAL_DANGER_KEYWORDS.some((keyword) =>
      normalized.includes(keyword.toLowerCase()),
    );
  });
}

function buildRecommendedAction(riskLevel: RiskLevel, flags: string[]): string {
  if (riskLevel === "normal") {
    return "Routine home visit follow-up per schedule.";
  }

  if (riskLevel === "moderate") {
    return "Schedule ANM/PHC follow-up within 48 hours; reinforce IFA supplementation and repeat Hb check.";
  }

  const actions: string[] = [];
  if (flags.includes("Adverse Event Following Immunization (AEFI)")) {
    actions.push("Report AEFI immediately to PHC Medical Officer and monitor child closely.");
  }
  if (
    flags.includes("High BP in Pregnancy (Pre-eclampsia Risk)") ||
    flags.includes("Maternal Danger Sign Reported")
  ) {
    actions.push("Urgent PHC/FRU referral for obstetric evaluation and pre-eclampsia management.");
  }
  if (flags.includes("Severe Anemia (Hb < 7.0 g/dL)")) {
    actions.push("Urgent PHC referral for severe anemia workup and parenteral iron/transfusion assessment.");
  }
  if (flags.includes("Critical Vital Sign Threshold Exceeded")) {
    actions.push("Immediate PHC Medical Officer referral for vitals stabilization and oxygen/fever care.");
  }

  return actions.length > 0
    ? actions.join(" ")
    : "Immediate PHC / Medical Officer referral required.";
}

/**
 * Deterministically evaluates clinical risk rules on extracted or edited visit fields.
 * Never delegates clinical threshold decisions to an LLM.
 */
export function evaluateRiskRules(draft: Partial<VisitRecord>): RiskEvaluationResult {
  const riskFlags: string[] = [];
  let riskLevel: RiskLevel = "normal";

  const category = draft.category;
  const vitals = draft.vitals ?? null;
  const pregnancy = draft.pregnancy ?? null;
  const vaccination = draft.vaccination ?? null;

  const bpSystolic = vitals?.bpSystolic;
  const bpDiastolic = vitals?.bpDiastolic;
  const temperatureF = vitals?.temperatureF;
  const spo2 = vitals?.spo2;
  const hemoglobin = pregnancy?.hemoglobin;

  // 1. Severe Pregnancy Hypertension (High)
  if (
    category === "pregnancy" &&
    ((isFiniteNumber(bpSystolic) && bpSystolic >= 140) ||
      (isFiniteNumber(bpDiastolic) && bpDiastolic >= 90))
  ) {
    riskFlags.push("High BP in Pregnancy (Pre-eclampsia Risk)");
    riskLevel = escalateRisk(riskLevel, "high");
  }

  // 2. Severe Anemia (High)
  if (isFiniteNumber(hemoglobin) && hemoglobin < 7.0) {
    riskFlags.push("Severe Anemia (Hb < 7.0 g/dL)");
    riskLevel = escalateRisk(riskLevel, "high");
  }

  // 3. Moderate Anemia in Pregnancy (Moderate)
  if (
    category === "pregnancy" &&
    isFiniteNumber(hemoglobin) &&
    hemoglobin >= 7.0 &&
    hemoglobin < 10.0
  ) {
    riskFlags.push("Moderate Anemia in Pregnancy (Hb 7.0-9.9 g/dL)");
    riskLevel = escalateRisk(riskLevel, "moderate");
  }

  // 4. Maternal Danger Signs (High)
  if (hasMaternalDangerSymptom(pregnancy?.symptoms)) {
    riskFlags.push("Maternal Danger Sign Reported");
    riskLevel = escalateRisk(riskLevel, "high");
  }

  // 5. Acute Vitals Alert (High)
  if (
    (isFiniteNumber(temperatureF) && temperatureF >= 102.0) ||
    (isFiniteNumber(spo2) && spo2 < 94) ||
    (isFiniteNumber(bpSystolic) && bpSystolic >= 160)
  ) {
    riskFlags.push("Critical Vital Sign Threshold Exceeded");
    riskLevel = escalateRisk(riskLevel, "high");
  }

  // 6. Childhood AEFI (High)
  if (vaccination?.adverseReaction === true) {
    riskFlags.push("Adverse Event Following Immunization (AEFI)");
    riskLevel = escalateRisk(riskLevel, "high");
  }

  return {
    riskLevel,
    riskFlags,
    recommendedAction: buildRecommendedAction(riskLevel, riskFlags),
  };
}
