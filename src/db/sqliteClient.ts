import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";

export type DatabaseHandle = Pick<
  SQLiteDatabase,
  "execAsync" | "getFirstAsync" | "withTransactionAsync" | "runAsync" | "getAllAsync"
>;

export async function openAppDatabase(dbName: string): Promise<DatabaseHandle> {
  return openDatabaseAsync(dbName);
}
