import { parseArgs } from "node:util";
import { z } from "zod";
import { createUser } from "../db/user.ts";
import { logger } from "../logger.ts";
import { dateToISODateString } from "../service/date.ts";

export interface CreateUserArgs {
  username: string;
  password: string;
  startDate: string;
  isAdmin: boolean;
}

export const parseCreateUserArgs = (
  argv: string[],
  today: Date = new Date(),
): CreateUserArgs => {
  const { values: args } = parseArgs({
    args: argv,
    options: {
      username: { type: "string", short: "u" },
      password: { type: "string", short: "p" },
      "start-date": { type: "string", short: "s" },
      admin: { type: "boolean", default: false },
    },
  });

  if (!args.username || !args.password) {
    throw new Error("Both --username and --password must be provided");
  }

  const startDate = args["start-date"] ?? dateToISODateString(today);
  if (!z.iso.date().safeParse(startDate).success) {
    throw new Error("--start-date must be a valid date in YYYY-MM-DD format");
  }

  return {
    username: args.username,
    password: args.password,
    startDate,
    isAdmin: args.admin,
  };
};

const main = async () => {
  const userCreate = parseCreateUserArgs(process.argv.slice(2));
  if (!(await createUser(userCreate))) {
    throw new Error(`User "${userCreate.username}" already exists.`);
  }
  logger.info(`User "${userCreate.username}" created successfully.`);
};

if (import.meta.main) await main();
