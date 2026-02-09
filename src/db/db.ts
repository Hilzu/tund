import {
  DatabaseSync,
  type SQLInputValue,
  type SQLOutputValue,
} from "node:sqlite";
import exitHook from "exit-hook";
import { databaseFile } from "../config.ts";

const db = new DatabaseSync(databaseFile);

export const sql = db.createTagStore();

db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA synchronous = NORMAL;");
db.exec("PRAGMA busy_timeout = 5000;");

type RowType = Record<string, SQLOutputValue>;

type ParamsType = Record<string, SQLInputValue>;

export const all = (sql: string, params: ParamsType = {}): RowType[] => {
  const stmt = db.prepare(sql);
  return stmt.all(params);
};

export const exec = (sql: string): void => {
  db.exec(sql);
};

exitHook(() => {
  db.close();
});
