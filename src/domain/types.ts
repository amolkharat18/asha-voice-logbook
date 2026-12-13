export type UserRole = "asha_worker" | "phc_supervisor";

export type VisitCategory = "pregnancy" | "vaccination" | "general_vitals";

export type RiskLevel = "normal" | "moderate" | "high";

export type FollowUpStatus = "pending" | "followed_up" | "escalated_to_phc";

export interface PregnancyDetails {
  trimester: 1 | 2 | 3 | null;
  ancVisitNumber: number | null;
  hemoglobin: number | null;
  symptoms: string[];
}

export interface VaccinationDetails {
  childName: string;
  childAgeMonths: number | null;
  vaccinesGiven: string[];
  nextDueDate: string | null;
  adverseReaction: boolean;
  reactionNotes: string | null;
}

export interface VitalsDetails {
  bpSystolic: number | null;
  bpDiastolic: number | null;
  temperatureF: number | null;
  spo2: number | null;
  pulse: number | null;
}

export interface VisitRecord {
  id: string;
  createdAt: string;
  recordedByWorkerId: string;
  recordedByWorkerName: string;
  wardOrVillage: string;
  patientName: string;
  patientAge: number | null;
  category: VisitCategory;
  detectedLanguages: string[];
  rawTranscript: string;
  pregnancy: PregnancyDetails | null;
  vaccination: VaccinationDetails | null;
  vitals: VitalsDetails | null;
  riskLevel: RiskLevel;
  riskFlags: string[];
  recommendedAction: string;
  followUpStatus: FollowUpStatus;
  supervisorNotes: string | null;
}

export interface RiskEvaluationResult {
  riskLevel: RiskLevel;
  riskFlags: string[];
  recommendedAction: string;
}

export type ExtractionSource = "gemini" | "fallback";

export interface ExtractionResult {
  record: VisitRecord;
  source: ExtractionSource;
  warning?: string;
}
