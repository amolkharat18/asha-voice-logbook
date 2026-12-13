import type {
  FollowUpStatus,
  PregnancyDetails,
  RiskLevel,
  VaccinationDetails,
  VisitCategory,
  VisitRecord,
  VitalsDetails,
} from "@/domain/types";

export const DB_NAME = "asha_logbook.db";

export const CREATE_VISIT_RECORDS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS visit_records (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  worker_id TEXT NOT NULL,
  worker_name TEXT NOT NULL,
  ward_or_village TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  patient_age INTEGER,
  category TEXT NOT NULL,
  detected_languages TEXT NOT NULL,
  raw_transcript TEXT NOT NULL,
  structured_payload TEXT NOT NULL,
  risk_level TEXT NOT NULL,
  risk_flags TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  follow_up_status TEXT NOT NULL DEFAULT 'pending',
  supervisor_notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_visit_records_worker ON visit_records(worker_id);
CREATE INDEX IF NOT EXISTS idx_visit_records_risk_status ON visit_records(risk_level, follow_up_status);
CREATE INDEX IF NOT EXISTS idx_visit_records_created ON visit_records(created_at DESC);
`;

export interface VisitRecordRow {
  id: string;
  created_at: string;
  worker_id: string;
  worker_name: string;
  ward_or_village: string;
  patient_name: string;
  patient_age: number | null;
  category: string;
  detected_languages: string;
  raw_transcript: string;
  structured_payload: string;
  risk_level: string;
  risk_flags: string;
  recommended_action: string;
  follow_up_status: string;
  supervisor_notes: string | null;
}

interface StructuredPayload {
  pregnancy: PregnancyDetails | null;
  vaccination: VaccinationDetails | null;
  vitals: VitalsDetails | null;
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function rowToVisitRecord(row: VisitRecordRow): VisitRecord {
  const payload = safeParseJson<StructuredPayload>(row.structured_payload, {
    pregnancy: null,
    vaccination: null,
    vitals: null,
  });

  return {
    id: row.id,
    createdAt: row.created_at,
    recordedByWorkerId: row.worker_id,
    recordedByWorkerName: row.worker_name,
    wardOrVillage: row.ward_or_village,
    patientName: row.patient_name,
    patientAge: row.patient_age,
    category: row.category as VisitCategory,
    detectedLanguages: safeParseJson<string[]>(row.detected_languages, ["en"]),
    rawTranscript: row.raw_transcript,
    pregnancy: payload.pregnancy ?? null,
    vaccination: payload.vaccination ?? null,
    vitals: payload.vitals ?? null,
    riskLevel: row.risk_level as RiskLevel,
    riskFlags: safeParseJson<string[]>(row.risk_flags, []),
    recommendedAction: row.recommended_action,
    followUpStatus: row.follow_up_status as FollowUpStatus,
    supervisorNotes: row.supervisor_notes ?? null,
  };
}

export function visitRecordToRowParams(record: VisitRecord): [
  string,
  string,
  string,
  string,
  string,
  string,
  number | null,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string | null,
] {
  const structuredPayload: StructuredPayload = {
    pregnancy: record.pregnancy,
    vaccination: record.vaccination,
    vitals: record.vitals,
  };

  return [
    record.id,
    record.createdAt,
    record.recordedByWorkerId,
    record.recordedByWorkerName,
    record.wardOrVillage,
    record.patientName,
    record.patientAge,
    record.category,
    JSON.stringify(record.detectedLanguages),
    record.rawTranscript,
    JSON.stringify(structuredPayload),
    record.riskLevel,
    JSON.stringify(record.riskFlags),
    record.recommendedAction,
    record.followUpStatus,
    record.supervisorNotes,
  ];
}
