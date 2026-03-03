import { join as pathJoin } from "node:path";
// eslint-disable-next-line n/no-unsupported-features/node-builtins
import { createZstdCompress } from "node:zlib";
import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { unlink } from "node:fs/promises";
import { deleteOldSessions } from "../db/session.ts";
import { logger } from "../logger.ts";
import { backup, exec } from "../db/db.ts";
import { backupDirectory } from "../config.ts";

const compressFile = async (filePath: string): Promise<void> => {
  const zstd = createZstdCompress();
  const source = createReadStream(filePath);
  const destination = createWriteStream(`${filePath}.zst`);
  await pipeline(source, zstd, destination);
  await unlink(filePath);
};

const main = async () => {
  logger.info("Running daily cleanup...");

  const res = deleteOldSessions();
  logger.info("Deleted old sessions", { ...res });

  exec("PRAGMA optimize;");
  logger.info("Optimized database");

  exec("PRAGMA wal_checkpoint(TRUNCATE);");
  logger.info("Checkpointed WAL");

  const fileTimestamp = new Date()
    .toISOString()
    .replace(/:/g, "-")
    .replace(/\..+/, "");
  const backupFilename = `backup-${fileTimestamp}.db`;
  const backupPath = pathJoin(backupDirectory, backupFilename);
  await backup(backupPath);
  await compressFile(backupPath);
  logger.info("Database backup completed", { backupPath });
};

if (import.meta.main) await main();
