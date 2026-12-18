import { join as pathJoin } from "node:path";
// eslint-disable-next-line n/no-unsupported-features/node-builtins
import { createZstdCompress } from "node:zlib";
import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { unlink } from "node:fs/promises";
import process from "node:process";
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
  const startedAt = Date.now();
  logger.info("Daily cleanup started");

  try {
    const res = deleteOldSessions();

    exec("PRAGMA optimize;");
    exec("PRAGMA wal_checkpoint(TRUNCATE);");

    const fileTimestamp = new Date()
      .toISOString()
      .replace(/:/g, "-")
      .replace(/\..+/, "");
    const backupFilename = `backup-${fileTimestamp}.db`;
    const backupPath = pathJoin(backupDirectory, backupFilename);
    await backup(backupPath);
    await compressFile(backupPath);

    logger.info("Daily cleanup completed", {
      deletedSessions: res.changes,
      backupPath: `${backupPath}.zst`,
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    logger.error("Daily cleanup failed", error, {
      durationMs: Date.now() - startedAt,
    });
    process.exitCode = 1;
  }
};

if (import.meta.main) await main();
