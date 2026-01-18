import { constants } from "node:os";
import exitHook from "exit-hook";
import * as z from "zod";
import { fi } from "zod/locales";
import packageJson from "../package.json" with { type: "json" };
import { app } from "./app.ts";
import { port } from "./config.ts";
import { logger } from "./logger.ts";

logger.info(`Starting ${packageJson.name} v${packageJson.version}...`);

z.config(fi());

const server = app.listen(port, (err) => {
  if (err) {
    logger.error("Error starting server:", { err });
    throw new Error("Failed to start server");
  }
  logger.info("Server listening", server.address());
});

const signalNames = new Map(
  Object.entries(constants.signals).map(([name, number]) => [number, name]),
);

exitHook((signal) => {
  const signalName = signalNames.get(signal - 128) ?? String(signal);
  logger.info(`Exiting with signal/code: ${signalName}`);
});
