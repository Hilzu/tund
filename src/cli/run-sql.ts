import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { executeSQL } from "../db/db.ts";

const { values: args } = parseArgs({
  options: {
    file: { type: "string", short: "f" },
    command: { type: "string", short: "c" },
  },
});

const main = async () => {
  let sql: string;
  if (args.command) sql = args.command;
  else if (args.file) sql = await readFile(args.file, "utf-8");
  else throw new Error("Either --file or --command must be provided");

  const rows = executeSQL(sql);
  console.table(rows);
};

if (import.meta.main) await main();
