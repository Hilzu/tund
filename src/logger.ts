/* eslint-disable no-console */

import { styleText } from "node:util";
import { logTimestamp } from "./config.ts";

const stringifyData = (data: Record<string, unknown>): string => {
  return Object.entries(data)
    .map(([key, value]) => {
      if (typeof value === "string") return `${key}=${value}`;
      if (typeof value === "number" || typeof value === "boolean")
        return `${key}=${value.toString()}`;
      if (value === null) return `${key}=null`;
      if (typeof value === "object") return `${key}=${JSON.stringify(value)}`;
      if (typeof value === "undefined") return `${key}=undefined`;
      if (typeof value === "bigint") return `${key}=${value.toString()}`;
      if (typeof value === "symbol") return `${key}=${value.toString()}`;
      if (typeof value === "function")
        return `${key}=[Function: ${value.name || "anonymous"}]`;
      return `${key}=unknown`;
    })
    .join(" ");
};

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
  level: string,
  message: string,
  data?: Record<string, unknown>,
  err?: unknown,
) => {
  const timestamp = dateTimeFormat.format(new Date());
  const l = level.toUpperCase();
  const levelColor =
    l === "INFO" ? "green"
    : l === "WARN" ? "yellow"
    : l === "ERROR" ? "red"
    : "white";
  const timestampStr = logTimestamp ? `[${styleText("gray", timestamp)}] ` : "";
  const logMessage = `${timestampStr}[${styleText(levelColor, l)}] ${styleText("blueBright", message)}`;
  if (data && err) console.log(logMessage, stringifyData(data), err);
  else if (data) console.log(logMessage, stringifyData(data));
  else if (err) console.log(logMessage, err);
  else console.log(logMessage);
};

export const logger = {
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
