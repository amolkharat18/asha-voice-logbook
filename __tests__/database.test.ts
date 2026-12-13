import {
  getAllRecords,
  getRecordsByWorker,
  initDatabase,
  insertVisitRecord,
  resetDatabaseForTests,
  updateFollowUpStatus,
} from "@/db/database";
import type { VisitRecordRow } from "@/db/schema";
import { SEED_VISIT_RECORDS } from "@/db/seed";
import { evaluateRiskRules } from "@/domain/riskEngine";
import type { VisitRecord } from "@/domain/types";

const mockRows = new Map<string, VisitRecordRow>();

const mockDb = {
  execAsync: jest.fn(async () => {}),
  getFirstAsync: jest.fn(async () => ({ count: mockRows.size })),
  withTransactionAsync: jest.fn(async (fn: () => Promise<void>) => {
    await fn();
  }),
  runAsync: jest.fn(async (sql: string, params: unknown[] = []) => {
    if (sql.includes("INSERT OR REPLACE INTO visit_records")) {
      const row: VisitRecordRow = {
        id: String(params[0]),
        created_at: String(params[1]),
        worker_id: String(params[2]),
        worker_name: String(params[3]),
        ward_or_village: String(params[4]),
        patient_name: String(params[5]),
        patient_age: (params[6] as number | null) ?? null,
        category: String(params[7]),
        detected_languages: String(params[8]),
        raw_transcript: String(params[9]),
        structured_payload: String(params[10]),
        risk_level: String(params[11]),
        risk_flags: String(params[12]),
        recommended_action: String(params[13]),
        follow_up_status: String(params[14]),
        supervisor_notes: (params[15] as string | null) ?? null,
      };
      mockRows.set(row.id, row);
      return;
    }

    if (sql.includes("UPDATE visit_records SET follow_up_status")) {
      if (params.length === 3) {
        const id = String(params[2]);
        const existing = mockRows.get(id);
        if (existing) {
          existing.follow_up_status = String(params[0]);
          existing.supervisor_notes = (params[1] as string | null) ?? null;
        }
      } else {
        const id = String(params[1]);
        const existing = mockRows.get(id);
        if (existing) {
          existing.follow_up_status = String(params[0]);
        }
      }
    }
  }),
  getAllAsync: jest.fn(async (sql: string, params: unknown[] = []) => {
    let list = Array.from(mockRows.values());
    if (sql.includes("WHERE worker_id = ?")) {
      const workerId = String(params[0]);
      list = list.filter((r) => r.worker_id === workerId);
    }
    return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }),
};

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: jest.fn(async () => mockDb),
}));

describe("Stage 3 Seed Data", () => {
  it("contains 8 realistic records (3 high, 2 moderate, 3 normal) across Ward 4 and Ward 5", () => {
    expect(SEED_VISIT_RECORDS).toHaveLength(8);

    const highCount = SEED_VISIT_RECORDS.filter(
      (r) => r.riskLevel === "high",
    ).length;
    const modCount = SEED_VISIT_RECORDS.filter(
      (r) => r.riskLevel === "moderate",
    ).length;
    const normCount = SEED_VISIT_RECORDS.filter(
      (r) => r.riskLevel === "normal",
    ).length;

    expect(highCount).toBe(3);
    expect(modCount).toBe(2);
    expect(normCount).toBe(3);

    const wards = new Set(SEED_VISIT_RECORDS.map((r) => r.wardOrVillage));
    expect(wards.has("Ward 4 - Kalwa")).toBe(true);
    expect(wards.has("Ward 5 - Kalwa")).toBe(true);

    for (const record of SEED_VISIT_RECORDS) {
      const evaluated = evaluateRiskRules(record);
      expect(record.riskLevel).toBe(evaluated.riskLevel);
      expect(record.riskFlags).toEqual(evaluated.riskFlags);
    }
  });
});

describe("Stage 3 SQLite Repository", () => {
  beforeEach(() => {
    mockRows.clear();
    resetDatabaseForTests();
    jest.clearAllMocks();
  });

  it("seeds 8 records on first launch when visit_records is empty", async () => {
    await initDatabase();
    const all = await getAllRecords();
    expect(all).toHaveLength(8);
    expect(mockDb.withTransactionAsync).toHaveBeenCalledTimes(1);
  });

  it("does not re-seed when visit_records already has rows", async () => {
    await initDatabase();
    resetDatabaseForTests();
    jest.clearAllMocks();

    await initDatabase();
    expect(mockDb.withTransactionAsync).not.toHaveBeenCalled();
    const all = await getAllRecords();
    expect(all).toHaveLength(8);
  });

  it("enforces evaluateRiskRules on insertVisitRecord and retrieves by worker", async () => {
    await initDatabase();

    const custom: VisitRecord = {
      id: "custom-01",
      createdAt: new Date().toISOString(),
      recordedByWorkerId: "asha-01",
      recordedByWorkerName: "Sunita Patil",
      wardOrVillage: "Ward 4 - Kalwa",
      patientName: "Test Patient",
      patientAge: 55,
      category: "general_vitals",
      detectedLanguages: ["en"],
      rawTranscript: "SpO2 90%",
      pregnancy: null,
      vaccination: null,
      vitals: {
        bpSystolic: 120,
        bpDiastolic: 80,
        temperatureF: 98.6,
        spo2: 90,
        pulse: 95,
      },
      riskLevel: "normal", // intentionally wrong to verify override
      riskFlags: [],
      recommendedAction: "Routine",
      followUpStatus: "pending",
      supervisorNotes: null,
    };

    const saved = await insertVisitRecord(custom);
    expect(saved.riskLevel).toBe("high");
    expect(saved.riskFlags).toContain("Critical Vital Sign Threshold Exceeded");

    const workerRows = await getRecordsByWorker("asha-01");
    expect(workerRows.some((r) => r.id === "custom-01")).toBe(true);
  });

  it("updates follow-up status and supervisor notes", async () => {
    await initDatabase();
    await updateFollowUpStatus(
      "seed-visit-01",
      "escalated_to_phc",
      "Ambulance dispatched",
    );

    const all = await getAllRecords();
    const updated = all.find((r) => r.id === "seed-visit-01");
    expect(updated?.followUpStatus).toBe("escalated_to_phc");
    expect(updated?.supervisorNotes).toBe("Ambulance dispatched");
  });
});
