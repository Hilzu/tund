import exitHook from "exit-hook";
import packageJson from "../package.json" with { type: "json" };
import { server } from "./api/server.ts";
import { port } from "./config.ts";
import { closeDatabase } from "./db.ts";

console.log(`Starting ${packageJson.name} v${packageJson.version}...`);

server.listen(port, () => {
  console.log("Server listening", server.address());
});

exitHook((signal) => {
  console.log(`Exiting due to signal: ${String(signal)}`);
  closeDatabase();
});
