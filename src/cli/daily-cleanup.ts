import { deleteOldSessions } from "../db/session.ts";
import { logger } from "../logger.ts";
import { exec } from "../db/db.ts";

const main = () => {
  logger.info("Running daily cleanup...");

  const res = deleteOldSessions();
  logger.info("Deleted old sessions", { ...res });

  exec("VACUUM");
  logger.info("Vacuumed database");
};

if (import.meta.main) main();
