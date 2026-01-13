import { server } from "./api/server.ts";
import { port } from "./config.ts";
import packageJson from "../package.json" with { type: "json" };

console.log(`Starting ${packageJson.name} v${packageJson.version}...`);

server.listen(port, () => {
  console.log("Server listening", server.address());
});
