import { evaluateRiskRules } from "@/domain/riskEngine";
import type { FollowUpStatus, VisitRecord } from "@/domain/types";
import {
  CREATE_VISIT_RECORDS_TABLE_SQL,
  DB_NAME,
  rowToVisitRecord,
  type VisitRecordRow,
  visitRecordToRowParams,
} from "./schema";
import { SEED_VISIT_RECORDS } from "./seed";
import { type DatabaseHandle, openAppDatabase } from "./sqliteClient";

const INSERT_OR_REPLACE_SQL = `
INSERT OR REPLACE INTO visit_records (
  id,
  created_at,
  worker_id,
  worker_name,
  ward_or_village,
  patient_name,
  patient_age,
  category,
  detected_languages,
  raw_transcript,
  structured_payload,
  risk_level,
  risk_flags,
  recommended_action,
  follow_up_status,
  supervisor_notes
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
`;

let dbInstance: DatabaseHandle | null = null;
let initPromise: Promise<DatabaseHandle> | null = null;

/**
 * Resets cached singleton handles (used in unit tests).
 */
export function resetDatabaseForTests(): void {
  dbInstance = null;
  initPromise = null;
}

/**
 * Initializes `asha_logbook.db`, ensures schema exists, and seeds 8 demo records
 * on first launch when `visit_records` is empty.
 */
export async function initDatabase(): Promise<DatabaseHandle> {
  if (dbInstance) {
    return dbInstance;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const db = await openAppDatabase(DB_NAME);
    await db.execAsync(CREATE_VISIT_RECORDS_TABLE_SQL);

    const countRow = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) as count FROM visit_records;",
    );
    const total = countRow?.count ?? 0;

    if (total === 0) {
      await db.withTransactionAsync(async () => {
        for (const seed of SEED_VISIT_RECORDS) {
          await db.runAsync(
            INSERT_OR_REPLACE_SQL,
            visitRecordToRowParams(seed),
          );
        }
      });
    }

    dbInstance = db;
    return db;
  })();

  try {
    return await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}

/**
 * Inserts or updates a visit record, enforcing deterministic risk evaluation
 * before persistence.
 */
export async function insertVisitRecord(record: VisitRecord): Promise<VisitRecord> {
  const db = await initDatabase();
  const risk = evaluateRiskRules(record);
  const normalized: VisitRecord = {
    ...record,
    riskLevel: risk.riskLevel,
    riskFlags: risk.riskFlags,
    recommendedAction: risk.recommendedAction,
  };

  await db.runAsync(INSERT_OR_REPLACE_SQL, visitRecordToRowParams(normalized));
  return normalized;
}

export async function getRecordsByWorker(
  workerId: string,
): Promise<VisitRecord[]> {
  const db = await initDatabase();
  const rows = await db.getAllAsync<VisitRecordRow>(
    "SELECT * FROM visit_records WHERE worker_id = ? ORDER BY created_at DESC;",
    [workerId],
  );
  return rows.map(rowToVisitRecord);
}

export async function getAllRecords(): Promise<VisitRecord[]> {
  const db = await initDatabase();
  const rows = await db.getAllAsync<VisitRecordRow>(
    "SELECT * FROM visit_records ORDER BY created_at DESC;",
  );
  return rows.map(rowToVisitRecord);
}

export async function updateFollowUpStatus(
  id: string,
  status: FollowUpStatus,
  supervisorNotes?: string | null,
): Promise<void> {
  const db = await initDatabase();
  if (supervisorNotes !== undefined) {
    await db.runAsync(
      "UPDATE visit_records SET follow_up_status = ?, supervisor_notes = ? WHERE id = ?;",
      [status, supervisorNotes, id],
    );
  } else {
    await db.runAsync(
      "UPDATE visit_records SET follow_up_status = ? WHERE id = ?;",
      [status, id],
    );
  }
}
