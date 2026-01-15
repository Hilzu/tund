import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { exec, executeSQL } from "../db/db.ts";

const { values: args } = parseArgs({
  options: {
    file: { type: "string", short: "f" },
    command: { type: "string", short: "c" },
  },
});

const main = async () => {
  if (args.command) {
    const rows = executeSQL(args.command);
    console.table(rows);
  } else if (args.file) {
    const sql = await readFile(args.file, "utf-8");
    exec(sql);
  } else throw new Error("Either --file or --command must be provided");
};

if (import.meta.main) await main();
