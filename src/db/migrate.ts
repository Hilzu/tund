import { readdir, readFile } from "node:fs/promises";
import { logger } from "../logger.ts";
import { all, exec, sql } from "./db.ts";

const defaultMigrationsDirectory = new URL("./migrations/", import.meta.url);

// Files are named like 0002_time_entry_per_user.sql.
const migrationFilePattern = /^(\d{4})_[a-z0-9_]+\.sql$/;

interface Migration {
  version: number;
  name: string;
  url: URL;
}

const listMigrations = async (directory: URL): Promise<Migration[]> => {
  const files = await readdir(directory);
  const migrations = files
    .flatMap((name) => {
      const version = migrationFilePattern.exec(name)?.[1];
      if (version === undefined) return [];
      return [
        { version: Number(version), name, url: new URL(name, directory) },
      ];
    })
    .sort((a, b) => a.version - b.version);

  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw new Error(
        `Migration versions must run from 1 without gaps or duplicates: ${migration.name}`,
      );
    }
  });
  return migrations;
};

const getSchemaVersion = (): number => {
  const version = sql.get`PRAGMA user_version`?.user_version;
  if (typeof version !== "number") {
    throw new Error("Could not read the database schema version");
  }
  return version;
};

// Databases created from schema.sql before migrations existed have the tables
// of migration 1 but schema version 0.
const hasPreMigrationSchema = (): boolean =>
  sql.get`
    SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'app_user'
  ` !== undefined;

const applyMigration = (migration: Migration, migrationSQL: string): void => {
  // PRAGMA foreign_keys has no effect inside a transaction, so it is switched
  // off before the transaction starts. This lets migrations rebuild tables.
  exec("PRAGMA foreign_keys = OFF");
  try {
    // IMMEDIATE takes the write lock up front, so a second process starting
    // at the same time waits here and then sees the new version.
    exec("BEGIN IMMEDIATE");
    try {
      if (getSchemaVersion() >= migration.version) {
        exec("ROLLBACK");
        return;
      }

      const isBaseline = migration.version === 1 && hasPreMigrationSchema();
      if (!isBaseline) exec(migrationSQL);

      const violations = all("PRAGMA foreign_key_check");
      if (violations.length > 0) {
        throw new Error(
          `Migration ${migration.name} leaves foreign key violations: ${JSON.stringify(violations)}`,
        );
      }

      // PRAGMA values cannot be bound as parameters. The version is an integer
      // parsed from a migration file name, not user input.
      exec(`PRAGMA user_version = ${String(migration.version)}`);
      exec("COMMIT");

      if (isBaseline) {
        logger.info("Marked existing database schema as migrated", {
          migration: migration.name,
        });
      } else {
        logger.info("Applied database migration", {
          migration: migration.name,
        });
      }
    } catch (error) {
      exec("ROLLBACK");
      throw error;
    }
  } finally {
    exec("PRAGMA foreign_keys = ON");
  }
};

/**
 * Applies pending migrations from `src/db/migrations/` in order. Each
 * migration runs in its own transaction and records its number in
 * `PRAGMA user_version`.
 */
export const migrate = async (
  directory: URL = defaultMigrationsDirectory,
): Promise<void> => {
  const migrations = await listMigrations(directory);
  const latestVersion = migrations.at(-1)?.version ?? 0;
  const currentVersion = getSchemaVersion();
  if (currentVersion > latestVersion) {
    throw new Error(
      `Database schema version ${String(currentVersion)} is newer than the latest migration ${String(latestVersion)}`,
    );
  }

  for (const migration of migrations) {
    if (getSchemaVersion() >= migration.version) continue;
    const migrationSQL = await readFile(migration.url, "utf8");
    applyMigration(migration, migrationSQL);
  }
};
