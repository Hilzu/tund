import type { SQLOutputValue } from "node:sqlite";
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
}): number | "missing-project" | "duplicate" => {
  const { changes, lastInsertRowid } = sql.run`
    INSERT INTO code (customer_id, code_text, label, created_by)
    SELECT customer_id, ${codeText}, ${label}, ${createdBy}
    FROM customer
    WHERE customer_id = ${projectID} AND is_active = 1
    ON CONFLICT(customer_id, code_text) DO NOTHING
  `;
  if (changes) return Number(lastInsertRowid);
  return (
      sql.get`
    SELECT 1 FROM customer WHERE customer_id = ${projectID} AND is_active = 1
  `
    ) ?
      "duplicate"
    : "missing-project";
};

export interface BillingCode {
  codeID: number;
  codeText: string;
  label: string | null;
  projectID: number;
  projectName: string;
}

export const readBillingCode = (
  row: Record<string, SQLOutputValue>,
): BillingCode => ({
  codeID: row.codeID as number,
  codeText: row.codeText as string,
  label: row.label as string | null,
  projectID: row.projectID as number,
  projectName: row.projectName as string,
});

export const getCodes = () =>
  sql.all`
    SELECT c.code_id AS codeID, c.code_text AS codeText, c.label,
      p.customer_id AS projectID, p.name AS projectName
    FROM code c
    JOIN customer p ON p.customer_id = c.customer_id
    ORDER BY c.code_text, p.name, p.customer_id
  `.map(readBillingCode);

export const codeExists = (codeID: number): boolean =>
  sql.get`SELECT 1 FROM code WHERE code_id = ${codeID}` !== undefined;

export const getManagementCodes = () =>
  sql.all`
    SELECT c.code_id AS codeID, c.code_text AS codeText, c.label,
      p.customer_id AS projectID, p.name AS projectName, c.is_active AS isActive
    FROM code c
    JOIN customer p ON p.customer_id = c.customer_id
    ORDER BY p.name, p.customer_id, c.code_text
  `.map((row) => ({
    ...readBillingCode(row),
    isActive: row.isActive === 1,
  }));
