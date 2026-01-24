import { sql } from "./db.ts";

export const getCodes = () => {
  return sql.all`
    SELECT
      code_id AS codeID,
      code_text AS codeText,
      label
    FROM code
    ORDER BY code_text
  ` as unknown as { codeID: number; codeText: string; label: string }[];
};
