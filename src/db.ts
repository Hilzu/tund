import {
  DatabaseSync,
  type SQLInputValue,
  type SQLOutputValue,
} from "node:sqlite";
import { databaseFile } from "./config.ts";

const database = new DatabaseSync(databaseFile);

database.exec("PRAGMA foreign_keys = ON;");
database.exec("PRAGMA journal_mode = WAL;");
database.exec("PRAGMA synchronous = NORMAL;");

export const closeDatabase = (): void => {
  database.close();
};

export const executeSQL = (
  sql: string,
  params: SQLInputValue[] = [],
): Record<string, SQLOutputValue>[] => {
  const statement = database.prepare(sql);
  return statement.all(...params);
};
