import type { VisitRecordRow } from "./schema";

export interface DatabaseHandle {
  execAsync: (sql: string) => Promise<void>;
  getFirstAsync: <T>(sql: string) => Promise<T | null>;
  withTransactionAsync: (fn: () => Promise<void>) => Promise<void>;
  runAsync: (sql: string, params?: unknown[]) => Promise<unknown>;
  getAllAsync: <T>(sql: string, params?: unknown[]) => Promise<T[]>;
}

const STORAGE_KEY = "asha_logbook_web_rows_v1";

function loadWebRows(): Map<string, VisitRecordRow> {
  const map = new Map<string, VisitRecordRow>();
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as VisitRecordRow[];
      for (const row of parsed) {
        map.set(row.id, row);
      }
    }
  } catch {
    // Ignore storage access failures in private/SSR contexts
  }
  return map;
}

function persistWebRows(map: Map<string, VisitRecordRow>): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify(Array.from(map.values())),
    );
  } catch {
    // Ignore storage write failures
  }
}

export async function openAppDatabase(_dbName: string): Promise<DatabaseHandle> {
  const rows = loadWebRows();

  return {
    execAsync: async () => {},
    getFirstAsync: async <T>() => ({ count: rows.size }) as unknown as T,
    withTransactionAsync: async (fn: () => Promise<void>) => {
      await fn();
      persistWebRows(rows);
    },
    runAsync: async (sql: string, params: unknown[] = []) => {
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
        rows.set(row.id, row);
        persistWebRows(rows);
      } else if (sql.includes("UPDATE visit_records SET follow_up_status")) {
        if (params.length === 3) {
          const existing = rows.get(String(params[2]));
          if (existing) {
            existing.follow_up_status = String(params[0]);
            existing.supervisor_notes = (params[1] as string | null) ?? null;
            persistWebRows(rows);
          }
        } else if (params.length === 2) {
          const existing = rows.get(String(params[1]));
          if (existing) {
            existing.follow_up_status = String(params[0]);
            persistWebRows(rows);
          }
        }
      }
      return {};
    },
    getAllAsync: async <T>(sql: string, params: unknown[] = []) => {
      let list = Array.from(rows.values());
      if (sql.includes("WHERE worker_id = ?")) {
        const workerId = String(params[0]);
        list = list.filter((r) => r.worker_id === workerId);
      }
      list.sort((a, b) => b.created_at.localeCompare(a.created_at));
      return list as unknown as T[];
    },
  };
}
