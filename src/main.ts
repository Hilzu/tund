import { constants } from "node:os";
import exitHook from "exit-hook";
import * as z from "zod";
import { fi } from "zod/locales";
import { serve } from "@hono/node-server";
import packageJson from "../package.json" with { type: "json" };
import { app } from "./app.ts";
import { port } from "./config.ts";
import { logger } from "./logger.ts";
import { sql } from "./db/db.ts";

logger.info(`Starting ${packageJson.name} v${packageJson.version}...`);

z.config(fi());

const version = sql.get`SELECT sqlite_version() AS version`;
logger.info("Connected to SQLite", { version: version?.version });

serve({ fetch: app.fetch, port }, (info) => {
  logger.info(`Server is running`, { ...info });
});

const signalNames = new Map(
  Object.entries(constants.signals).map(([name, number]) => [number, name]),
);

exitHook((signal) => {
  const signalName = signalNames.get(signal - 128) ?? String(signal);
  logger.info(`Exiting with signal/code: ${signalName}`);
});
