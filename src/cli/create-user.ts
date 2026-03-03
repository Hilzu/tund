import { parseArgs } from "node:util";
import { createUser } from "../db/user.ts";
import { logger } from "../logger.ts";

const { values: args } = parseArgs({
  options: {
    username: { type: "string", short: "u" },
    password: { type: "string", short: "p" },
  },
});

const main = () => {
  if (!args.username || !args.password) {
    throw new Error("Both --username and --password must be provided");
  }
  createUser({
    username: args.username,
    password: args.password,
    startDate: new Date().toISOString(),
  });
  logger.info(`User "${args.username}" created successfully.`);
};

if (import.meta.main) main();
