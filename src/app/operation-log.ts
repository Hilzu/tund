import type { Context } from "hono";
import { logger } from "../logger.ts";

export const logOperation = (
  c: Context,
  action: string,
  actorUserID: number,
  details?: Record<string, string | number>,
): void => {
  logger.info("Application operation", {
    ...details,
    action,
    actorUserID,
    requestId: c.get("requestId"),
  });
};
