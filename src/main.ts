import "./tsx-loader.ts";
import { constants } from "node:os";
import exitHook, { asyncExitHook } from "exit-hook";
import * as z from "zod";
import { fi } from "zod/locales";
import { serve } from "@hono/node-server";
import packageJson from "../package.json" with { type: "json" };
import { port } from "./config.ts";
import { logger } from "./logger.ts";
import { sql } from "./db/db.ts";

logger.info(`Starting ${packageJson.name} v${packageJson.version}...`);

z.config(fi());

// Imported dynamically so that the `.tsx` loader is registered before the
// application's views are loaded.
const { app } = await import("./app.ts");

const version = sql.get`SELECT sqlite_version() AS version`;
logger.info("Connected to SQLite", { version: version?.version });

const server = serve({ fetch: app.fetch, port }, (info) => {
  logger.info(`Server is running`, { ...info });
});

const signalNames = new Map(
  Object.entries(constants.signals).map(([name, number]) => [number, name]),
);

exitHook((signal) => {
  const signalName = signalNames.get(signal - 128) ?? String(signal);
  logger.info(`Exiting with signal/code: ${signalName}`);
});

const closeServer = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) {
        logger.error("Error closing server", { err });
        reject(err);
      } else {
        logger.info("Server closed");
        resolve();
      }
    });
  });
};

asyncExitHook(closeServer, { wait: 500 });
