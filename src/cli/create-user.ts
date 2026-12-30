import { parseArgs } from "node:util";
import { createUser } from "../db/user.ts";
import { logger } from "../logger.ts";
import {
  isReasonableStartDate,
  PlainDateSchema,
  today as getToday,
} from "../service/date.ts";

export interface CreateUserArgs {
  username: string;
  password: string;
  startDate: Temporal.PlainDate;
  isAdmin: boolean;
}

export const parseCreateUserArgs = (
  argv: string[],
  today: Temporal.PlainDate = getToday(),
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

  let startDate = today;
  if (args["start-date"] !== undefined) {
    const parsed = PlainDateSchema.safeParse(args["start-date"]);
    if (!parsed.success) {
      throw new Error("--start-date must be a valid date in YYYY-MM-DD format");
    }
    startDate = parsed.data;
  }
  if (!isReasonableStartDate(startDate, today)) {
    throw new Error(
      "--start-date must be on or after 2000-01-01 and at most a year from today",
    );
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
