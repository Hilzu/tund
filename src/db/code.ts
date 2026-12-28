import { sql } from "./db.ts";

export const createCode = ({
  projectID,
  codeText,
  label,
  createdBy,
}: {
  projectID: number;
  codeText: string;
  label: string;
  createdBy: number;
}): "created" | "missing-project" | "duplicate" => {
  const { changes } = sql.run`
    INSERT INTO code (customer_id, code_text, label, created_by)
    SELECT customer_id, ${codeText}, ${label}, ${createdBy}
    FROM customer
    WHERE customer_id = ${projectID} AND is_active = 1
    ON CONFLICT(customer_id, code_text) DO NOTHING
  `;
  if (changes) return "created";
  return (
      sql.get`
    SELECT 1 FROM customer WHERE customer_id = ${projectID} AND is_active = 1
  `
    ) ?
      "duplicate"
    : "missing-project";
};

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

export const getManagementCodes = () =>
  sql.all`
    SELECT c.code_id AS codeID, c.code_text AS codeText, c.label,
      p.customer_id AS projectID, p.name AS projectName, c.is_active AS isActive
    FROM code c
    JOIN customer p ON p.customer_id = c.customer_id
    ORDER BY p.name, p.customer_id, c.code_text
  `.map((row) => ({
    ...(row as {
      codeID: number;
      codeText: string;
      label: string | null;
      projectID: number;
      projectName: string;
    }),
    isActive: row.isActive === 1,
  }));
