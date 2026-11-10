import writeExcelFile, { type SheetData } from "write-excel-file/node";
import { logger } from "../logger.ts";
import { getTimeEntriesForExport } from "../db/time-entry.ts";
import { formatDateShort } from "./format.ts";
import { isoDateStringToDate } from "./date.ts";

interface ExcelExportParams {
  userID: number;
  month: string;
}

const columns = [
  { header: "Päivämäärä", width: 15 },
  { header: "Tunnit", width: 10 },
  { header: "Tuntikoodi", width: 20 },
  { header: "Kuvaus", width: 50 },
];

export const excelExport = async (
  params: ExcelExportParams,
): Promise<Uint8Array<ArrayBuffer>> => {
  const { userID, month } = params;
  const sheetData: SheetData = [
    columns.map(({ header }) => ({ value: header, fontWeight: "bold" })),
  ];
  for (const entry of getTimeEntriesForExport(userID, month)) {
    sheetData.push([
      formatDateShort(isoDateStringToDate(entry.entryDate)),
      entry.minutes / 60,
      entry.codeText,
      entry.description,
    ]);
  }

  const file = await writeExcelFile(sheetData, {
    sheet: "Tunnit",
    columns: columns.map(({ width }) => ({ width })),
  }).toBuffer();
  logger.info("Excel export completed.");
  // A Buffer is a Uint8Array, but its type allows a SharedArrayBuffer behind
  // it, and Hono only accepts bodies backed by an ArrayBuffer. Copying the few
  // kilobytes satisfies the type without an assertion.
  return new Uint8Array(file);
};
