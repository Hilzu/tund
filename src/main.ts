import { constants } from "node:os";
import exitHook from "exit-hook";
import packageJson from "../package.json" with { type: "json" };
import { server } from "./api/server.ts";
import { port } from "./config.ts";

console.log(`Starting ${packageJson.name} v${packageJson.version}...`);

server.listen(port, () => {
  console.log("Server listening", server.address());
});

const signalNames = new Map(
  Object.entries(constants.signals).map(([name, number]) => [number, name]),
);

exitHook((signal) => {
  const signalName = signalNames.get(signal - 128) ?? String(signal);
  console.log(`Exiting with signal/code: ${signalName}`);
});
