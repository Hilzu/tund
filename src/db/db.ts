import {
  DatabaseSync,
  backup as backupDatabase,
  type SQLInputValue,
  type SQLOutputValue,
} from "node:sqlite";
import exitHook from "exit-hook";
import { databaseFile } from "../config.ts";
import { logger } from "../logger.ts";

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

export const transaction = <T>(callback: () => T): T => {
  db.exec("BEGIN");
  try {
    const result = callback();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
};

export const backup = async (backupFile: string): Promise<void> => {
  await backupDatabase(db, backupFile, {
    progress: (info) => {
      logger.debug("Database backup progress", { ...info });
    },
  });
};

exitHook(() => {
  db.close();
});
