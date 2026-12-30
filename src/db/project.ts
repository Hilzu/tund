import { sql } from "./db.ts";

export const createProject = (name: string, createdBy: number): number => {
  const { lastInsertRowid } = sql.run`
    INSERT INTO customer (name, created_by)
    VALUES (${name}, ${createdBy})
  `;
  return Number(lastInsertRowid);
};

export const getProjects = () =>
  sql.all`
    SELECT customer_id AS projectID, name, is_active AS isActive
    FROM customer
    ORDER BY name, customer_id
  `.map((row) => ({
    ...(row as { projectID: number; name: string }),
    isActive: row.isActive === 1,
  }));
