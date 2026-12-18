/* eslint-disable no-console */

import { inspect } from "node:util";
import { logLevel, logTimestamp, type LogLevel } from "./config.ts";

const levels: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const singleLine = (value: string): string =>
  value.replaceAll(/[\r\n]/g, "\\n");

const stringifyData = (data: Record<string, unknown>): string =>
  Object.entries(data)
    .map(
      ([key, value]) =>
        `${key}=${singleLine(inspect(value, { compact: true, breakLength: Infinity, colors: false }))}`,
    )
    .join(" ");

const dateTimeFormat = new Intl.DateTimeFormat("en-gb", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour12: false,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  fractionalSecondDigits: 3,
});

const log = (
  level: LogLevel,
  message: string,
  data?: Record<string, unknown>,
  err?: unknown,
) => {
  if (levels[level] < levels[logLevel]) return;

  const timestamp = dateTimeFormat.format(new Date());
  const timestampStr = logTimestamp ? `[${timestamp}] ` : "";
  const errorStr =
    err === undefined ? "" : (
      ` error=${singleLine(inspect(err, { compact: true, breakLength: Infinity, colors: false }))}`
    );
  const dataStr = data ? ` ${stringifyData(data)}` : "";
  const safeMessage = singleLine(message);
  console.log(
    `${timestampStr}[${level.toUpperCase()}] ${safeMessage}${dataStr}${errorStr}`,
  );
};

export const logger = {
  debug: (message: string, data?: Record<string, unknown>) => {
    log("debug", message, data);
  },
  info: (message: string, data?: Record<string, unknown>) => {
    log("info", message, data);
  },
  warn: (message: string, data?: Record<string, unknown>) => {
    log("warn", message, data);
  },
  error: (message: string, err: unknown, data?: Record<string, unknown>) => {
    log("error", message, data, err);
  },
  table: (data: unknown) => {
    console.table(data);
  },
};
