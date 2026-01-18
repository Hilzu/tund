import { constants } from "node:os";
import exitHook from "exit-hook";
import * as z from "zod";
import { fi } from "zod/locales";
import packageJson from "../package.json" with { type: "json" };
import { app } from "./app.ts";
import { port } from "./config.ts";

console.log(`Starting ${packageJson.name} v${packageJson.version}...`);

z.config(fi());

const server = app.listen(port, (err) => {
  if (err) {
    console.error("Error starting server:", err);
    throw new Error("Failed to start server");
  }
  console.log("Server listening", server.address());
});

const signalNames = new Map(
  Object.entries(constants.signals).map(([name, number]) => [number, name]),
);

exitHook((signal) => {
  const signalName = signalNames.get(signal - 128) ?? String(signal);
  console.log(`Exiting with signal/code: ${signalName}`);
});
