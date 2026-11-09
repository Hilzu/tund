import { sql, transaction } from "./db.ts";

export interface TimeEntry {
  timeEntryID: number;
  entryDate: string;
  codeText: string;
  codeLabel: string;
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
      c.code_text AS codeText,
      c.label AS codeLabel,
      te.minutes,
      te.description
    FROM time_entry te
    JOIN code c ON te.code_id = c.code_id
    WHERE
      te.created_by = ${userID}
      AND te.entry_date LIKE ${month} || '%'
    ORDER BY te.entry_date DESC, c.code_id
  ` as unknown as TimeEntry[];
};

interface CreateTimeEntryParams {
  userID: number;
  entryDate: string;
  codeID: number;
  minutes: number;
  description: string | undefined;
}

const nonBlankString = (str: string | undefined): string | null =>
  str && str.trim() !== "" ? str : null;

export const upsertTimeEntry = ({
  userID,
  codeID,
  entryDate,
  minutes,
  description,
}: CreateTimeEntryParams) => {
  sql.run`
    INSERT INTO time_entry (entry_date, code_id, minutes, description, created_by)
    VALUES (
      ${entryDate},
      ${codeID},
      ${minutes},
      ${nonBlankString(description)},
      ${userID}
    )
    ON CONFLICT (entry_date, code_id) DO UPDATE SET
      minutes = EXCLUDED.minutes + minutes,
      description = coalesce(description, EXCLUDED.description)
  `;
};

const insertTimeEntryIfMissing = ({
  userID,
  codeID,
  entryDate,
  minutes,
  description,
}: CreateTimeEntryParams) => {
  sql.run`
    INSERT INTO time_entry (entry_date, code_id, minutes, description, created_by)
    VALUES (
      ${entryDate},
      ${codeID},
      ${minutes},
      ${nonBlankString(description)},
      ${userID}
    )
    ON CONFLICT (entry_date, code_id) DO NOTHING
  `;
};

export const insertTimeEntries = (entries: CreateTimeEntryParams[]) => {
  transaction(() => {
    for (const entry of entries) {
      insertTimeEntryIfMissing(entry);
    }
  });
};

interface DeleteUserTimeEntryByID {
  userID: number;
  timeEntryID: number;
}

export const deleteUserTimeEntryByID = ({
  userID,
  timeEntryID,
}: DeleteUserTimeEntryByID) => {
  sql.run`
    DELETE FROM time_entry
    WHERE time_entry_id = ${timeEntryID} AND created_by = ${userID}
  `;
};

export const getTimeEntriesForExport = (userID: number, month: string) => {
  return sql.iterate`
    SELECT
      entry_date AS entryDate,
      code_text AS codeText,
      minutes,
      description
    FROM time_entry
    JOIN code ON time_entry.code_id = code.code_id
    WHERE time_entry.created_by = ${userID} AND entry_date LIKE ${month} || '%'
    ORDER BY entry_date
  ` as unknown as {
    entryDate: string;
    codeText: string;
    minutes: number;
    description: string | null;
  }[];
};
