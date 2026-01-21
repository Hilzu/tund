/* eslint-disable no-console */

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

export const logger = {
  info: (message: string, data?: Record<string, unknown>) => {
    if (data) console.log(message, stringifyData(data));
    else console.log(message);
  },
  warn: (message: string, data?: Record<string, unknown>) => {
    if (data) console.warn(message, stringifyData(data));
    else console.warn(message);
  },
  error: (
    message: string,
    data?: { data?: Record<string, unknown>; err: unknown },
  ) => {
    if (data) {
      if (data.data) console.error(message, stringifyData(data.data), data.err);
      else console.error(message, data.err);
    } else console.error(message);
  },
  table: (data: unknown) => {
    console.table(data);
  },
};
