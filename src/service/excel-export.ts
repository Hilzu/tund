import { PassThrough, Readable } from "node:stream";
import ExcelJS from "exceljs";
import { logger } from "../logger.ts";
import { getTimeEntriesForExport } from "../db/time-entry.ts";
import { formatDateShort } from "./format.ts";
import { isoDateStringToDate } from "./date.ts";

// eslint-disable-next-line import-x/no-named-as-default-member
const { WorkbookWriter } = ExcelJS.stream.xlsx;

interface CreateExportParams extends ExcelExportParams {
  workbook: ExcelJS.stream.xlsx.WorkbookWriter;
}

const createExport = (params: CreateExportParams) => () => {
  const { workbook, month, userID } = params;
  const ws = workbook.addWorksheet("Tunnit");
  ws.columns = [
    { header: "Päivämäärä", key: "date", width: 15 },
    { header: "Tunnit", key: "hours", width: 10 },
    { header: "Tuntikoodi", key: "projectCode", width: 20 },
    { header: "Kuvaus", key: "description", width: 50 },
  ];
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true };
  headerRow.commit();

  const rowIterator = getTimeEntriesForExport(userID, month);
  for (const entry of rowIterator) {
    const hours = entry.minutes / 60;
    ws.addRow({
      date: formatDateShort(isoDateStringToDate(entry.entryDate)),
      hours: hours,
      projectCode: entry.codeText,
      description: entry.description,
    }).commit();
  }

  ws.commit();
  workbook
    .commit()
    .then(() => {
      logger.info("Excel export completed.");
    })
    .catch((err: unknown) => {
      logger.error("Error during Excel export:", err);
    });
};

interface ExcelExportParams {
  userID: number;
  month: string;
}

export const excelExport = (params: ExcelExportParams): ReadableStream => {
  const excelStream = new PassThrough();
  const workbook = new WorkbookWriter({ stream: excelStream });
  queueMicrotask(createExport({ ...params, workbook }));
  return Readable.toWeb(excelStream);
};
