import { DatabaseSync } from "node:sqlite";
import { CompiledQuery, Kysely } from "kysely";
import {
  buildQueryFn,
  GenericSqliteDialect,
  type IGenericSqlite,
  parseBigInt,
} from "kysely-generic-sqlite";
import exitHook from "exit-hook";
import { databaseFile } from "../config.ts";

const parseBigIntSafe = (value: number | bigint): bigint => {
  const parsed = parseBigInt(value);
  if (!parsed) throw new Error("Failed to parse bigint value");
  return parsed;
};

const createSqliteExecutor = (
  db: DatabaseSync,
): IGenericSqlite<DatabaseSync> => {
  const getStmt = (sql: string) => {
    const stmt = db.prepare(sql);
    stmt.setReadBigInts(true);
    return stmt;
  };

  return {
    db,
    query: buildQueryFn({
      all: (sql, parameters = []) => getStmt(sql).all(...parameters),
      run: (sql, parameters = []) => {
        const { changes, lastInsertRowid } = getStmt(sql).run(...parameters);
        return {
          insertId: parseBigIntSafe(lastInsertRowid),
          numAffectedRows: parseBigIntSafe(changes),
        };
      },
    }),
    close: () => {
      db.close();
    },
    iterator: (isSelect, sql, parameters = []) => {
      if (!isSelect) {
        throw new Error("Only support select in stream()");
      }
      return getStmt(sql).iterate(...parameters);
    },
  };
};

export const db = new Kysely({
  dialect: new GenericSqliteDialect(() =>
    createSqliteExecutor(new DatabaseSync(databaseFile)),
  ),
});

export const executeSQL = (sql: string) => {
  return db.executeQuery(CompiledQuery.raw(sql));
};

exitHook(() => {
  void db.destroy();
});
