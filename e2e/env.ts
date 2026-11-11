import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

const projectRoot = resolve(import.meta.dirname, "..");

const env = parseEnv(
  readFileSync(resolve(projectRoot, "src/test/e2e.env"), "utf8"),
);

const requireEnv = (key: string): string => {
  const value = env[key];
  if (value === undefined) {
    throw new Error(`${key} is missing from src/test/e2e.env`);
  }
  return value;
};

/** Settings of the browser-test server, read from `src/test/e2e.env`. */
export const e2eEnv = {
  projectRoot,
  origin: requireEnv("ORIGIN"),
  databaseFile: resolve(projectRoot, requireEnv("DATABASE_FILE")),
};
