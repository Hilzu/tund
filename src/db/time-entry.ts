import { sql, transaction } from "./db.ts";
import type { BillingCode } from "./code.ts";

export interface TimeEntry extends BillingCode {
  timeEntryID: number;
  entryDate: string;
  minutes: number;
  description: string | null;
}

interface GetTimeEntriesParams {
  userID: number;
  month: string;
}

export const getTimeEntries = ({ userID, month }: GetTimeEntriesParams) => {
  return sql.all`
    SELECT
      te.time_entry_id AS timeEntryID,
      te.entry_date AS entryDate,
      c.code_id AS codeID,
      c.code_text AS codeText,
      c.label,
      p.customer_id AS projectID,
      p.name AS projectName,
      te.minutes,
      te.description
    FROM time_entry te
    JOIN code c ON te.code_id = c.code_id
    JOIN customer p ON p.customer_id = c.customer_id
    WHERE
      te.user_id = ${userID}
      AND te.entry_date >= ${month} || '-01'
      AND te.entry_date < date(${month} || '-01', '+1 month')
    ORDER BY te.entry_date DESC, c.code_id, te.time_entry_id
  ` as unknown as TimeEntry[];
};

interface CreateTimeEntryParams {
  userID: number;
  entryDate: string;
  codeID: number;
  minutes: number;
  description: string | undefined;
}

// Descriptions are trimmed so that entries differing only by surrounding
// whitespace count as the same entry.
const nonBlankString = (str: string | undefined): string | null => {
  const trimmed = str?.trim();
  return trimmed === undefined || trimmed === "" ? null : trimmed;
};

// Adds the minutes to the user's existing entry for the same day, code and
// description, or creates a new entry.
export const upsertTimeEntry = ({
  userID,
  codeID,
  entryDate,
  minutes,
  description,
}: CreateTimeEntryParams): number => {
  const row = sql.get`
    INSERT INTO time_entry (entry_date, code_id, minutes, description, user_id)
    VALUES (
      ${entryDate},
      ${codeID},
      ${minutes},
      ${nonBlankString(description)},
      ${userID}
    )
    ON CONFLICT (user_id, entry_date, code_id, ifnull(description, ''))
    DO UPDATE SET minutes = minutes + EXCLUDED.minutes
    RETURNING time_entry_id AS timeEntryID
  `;
  if (typeof row?.timeEntryID !== "number") {
    throw new Error("Time entry upsert did not return an ID");
  }
  return row.timeEntryID;
};

const insertTimeEntryIfMissing = ({
  userID,
  codeID,
  entryDate,
  minutes,
  description,
}: CreateTimeEntryParams): boolean => {
  const { changes } = sql.run`
    INSERT INTO time_entry (entry_date, code_id, minutes, description, user_id)
    VALUES (
      ${entryDate},
      ${codeID},
      ${minutes},
      ${nonBlankString(description)},
      ${userID}
    )
    ON CONFLICT (user_id, entry_date, code_id, ifnull(description, ''))
    DO NOTHING
  `;
  return Boolean(changes);
};

// Inserts the entries in one transaction, skipping any that already exist for
// the same user, day, code and description.
export const insertTimeEntries = (entries: CreateTimeEntryParams[]): number =>
  transaction(() => {
    let insertedCount = 0;
    for (const entry of entries) {
      if (insertTimeEntryIfMissing(entry)) insertedCount++;
    }
    return insertedCount;
  });

interface DeleteUserTimeEntryByID {
  userID: number;
  timeEntryID: number;
}

export const deleteUserTimeEntryByID = ({
  userID,
  timeEntryID,
}: DeleteUserTimeEntryByID): boolean => {
  const { changes } = sql.run`
    DELETE FROM time_entry
    WHERE time_entry_id = ${timeEntryID} AND user_id = ${userID}
  `;
  return Boolean(changes);
};

type ExportEntry = Pick<
  TimeEntry,
  | "entryDate"
  | "codeText"
  | "minutes"
  | "description"
  | "projectID"
  | "projectName"
>;

export function* getTimeEntriesForExport(userID: number, month: string) {
  for (const row of sql.iterate`
    SELECT
      entry_date AS entryDate,
      code_text AS codeText,
      minutes,
      description,
      p.customer_id AS projectID,
      p.name AS projectName
    FROM time_entry
    JOIN code ON time_entry.code_id = code.code_id
    JOIN customer p ON p.customer_id = code.customer_id
    WHERE
      time_entry.user_id = ${userID}
      AND entry_date >= ${month} || '-01'
      AND entry_date < date(${month} || '-01', '+1 month')
    ORDER BY entry_date, time_entry_id
  `) {
    yield row as ExportEntry;
  }
}
