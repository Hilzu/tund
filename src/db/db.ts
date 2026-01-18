import {
  DatabaseSync,
  type SQLInputValue,
  type SQLOutputValue,
  type StatementResultingChanges,
} from "node:sqlite";
import exitHook from "exit-hook";
import { databaseFile } from "../config.ts";

const db = new DatabaseSync(databaseFile);

db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA synchronous = NORMAL;");

type RowType = Record<string, SQLOutputValue>;

type ParamsType = Record<string, SQLInputValue>;

export const executeSQL = (sql: string, params: ParamsType = {}): RowType[] => {
  const stmt = db.prepare(sql);
  return stmt.all(params);
};

export const exec = (sql: string): void => {
  db.exec(sql);
};

interface SQLQuery<Row = RowType> {
  get: (params?: ParamsType) => Row | undefined;
  all: (params?: ParamsType) => Row[];
  run: (params?: ParamsType) => StatementResultingChanges;
}

export const loadQueryFromString = <Row = RowType>(
  sql: string,
): SQLQuery<Row> => {
  const stmt = db.prepare(sql.trim());
  return {
    get: (params: ParamsType = {}) => stmt.get(params) as Row | undefined,
    all: (params: ParamsType = {}) => stmt.all(params) as Row[],
    run: (params: ParamsType = {}) => stmt.run(params),
  };
};

exitHook(() => {
  db.close();
});
