import { env } from "node:process";

export const getEnv = (key: string, defaultValue?: string): string => {
  const value = env[key];
  if (value === undefined) {
    if (defaultValue === undefined) {
      throw new Error(`Environment variable ${key} is required`);
    }
    return defaultValue;
  }
  return value;
};

export const port = Number(getEnv("PORT"));

type NodeEnv = "development" | "production" | "test";

const getNodeEnv = (): NodeEnv => {
  const env = getEnv("NODE_ENV");
  if (env !== "development" && env !== "production" && env !== "test") {
    throw new Error(`Invalid NODE_ENV: ${env}`);
  }
  return env;
};

export const nodeEnv = getNodeEnv();

type AppEnv = "local" | "development" | "production";

const getAppEnv = (): AppEnv => {
  const env = getEnv("APP_ENV", "development");
  if (env !== "development" && env !== "production" && env !== "local") {
    throw new Error(`Invalid APP_ENV: ${env}`);
  }
  return env;
};

// The deployment environment, e.g. "staging" or "production"
export const appEnv = getAppEnv();

export const databaseFile = getEnv(
  "DATABASE_FILE",
  "./resources/database/db.sqlite",
);

export const origin = new URL(getEnv("ORIGIN"));

export const cookieSecret = Buffer.from(getEnv("COOKIE_SECRET"), "base64");

export const logTimestamp = getEnv("LOG_TIMESTAMP", "true") === "true";

export type LogLevel = "debug" | "info" | "warn" | "error";

const getLogLevel = (): LogLevel => {
  const level = getEnv("LOG_LEVEL", "info");
  if (
    level !== "debug" &&
    level !== "info" &&
    level !== "warn" &&
    level !== "error"
  ) {
    throw new Error(`Invalid LOG_LEVEL: ${level}`);
  }
  return level;
};

export const logLevel = getLogLevel();

export const backupDirectory = getEnv("BACKUP_DIRECTORY", "./backups");

export const appRevision = getEnv("APP_REVISION", "unknown");
