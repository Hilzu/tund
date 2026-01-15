import {
  DatabaseSync,
  type SQLInputValue,
  type SQLOutputValue,
} from "node:sqlite";
import exitHook from "exit-hook";
import { databaseFile } from "../config.ts";

const db = new DatabaseSync(databaseFile);

db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA synchronous = NORMAL;");

export const executeSQL = (
  sql: string,
  params: Record<string, SQLInputValue> = {},
): Record<string, SQLOutputValue>[] => {
  const stmt = db.prepare(sql);
  return stmt.all(params);
};

export const exec = (sql: string): void => {
  db.exec(sql);
};

exitHook(() => {
  db.close();
});
