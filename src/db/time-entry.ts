import type { SQLOutputValue } from "node:sqlite";
import { sql, transaction } from "./db.ts";
import { type BillingCode, readBillingCode } from "./code.ts";

export interface TimeEntry extends BillingCode {
  timeEntryID: number;
  entryDate: Temporal.PlainDate;
  minutes: number;
  description: string | null;
}

interface GetTimeEntriesParams {
  userID: number;
  month: Temporal.PlainYearMonth;
}

// Dates are stored as YYYY-MM-DD text, so a month is the half-open range from
// its first day to the first day of the next month.
const monthRange = (month: Temporal.PlainYearMonth) => ({
  start: month.toPlainDate({ day: 1 }).toString(),
  end: month.add({ months: 1 }).toPlainDate({ day: 1 }).toString(),
});

const readEntryDate = (row: Record<string, SQLOutputValue>) =>
  Temporal.PlainDate.from(row.entryDate as string);

export const getTimeEntries = ({
  userID,
  month,
}: GetTimeEntriesParams): TimeEntry[] => {
  const { start, end } = monthRange(month);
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
      AND te.entry_date >= ${start}
      AND te.entry_date < ${end}
    ORDER BY te.entry_date DESC, c.code_id, te.time_entry_id
  `.map((row) => ({
    ...readBillingCode(row),
    timeEntryID: row.timeEntryID as number,
    entryDate: readEntryDate(row),
    minutes: row.minutes as number,
    description: row.description as string | null,
  }));
};

interface CreateTimeEntryParams {
  userID: number;
  entryDate: Temporal.PlainDate;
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
      ${entryDate.toString()},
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
      ${entryDate.toString()},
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

export function* getTimeEntriesForExport(
  userID: number,
  month: Temporal.PlainYearMonth,
): Generator<ExportEntry> {
  const { start, end } = monthRange(month);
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
      AND entry_date >= ${start}
      AND entry_date < ${end}
    ORDER BY entry_date, time_entry_id
  `) {
    yield {
      entryDate: readEntryDate(row),
      codeText: row.codeText as string,
      minutes: row.minutes as number,
      description: row.description as string | null,
      projectID: row.projectID as number,
      projectName: row.projectName as string,
    };
  }
}
