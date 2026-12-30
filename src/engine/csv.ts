import type { WorkbookData, SheetData } from "../types/sheet";
import { createEmptySheet } from "../types/sheet";
import type { CellData, CellValue } from "../types/cell";
import { numberOfText } from "./cell-input";
import { toAddress } from "./cell-utils";

/** What some files begin with. It is before the first field, also when that is quoted. */
const BOM = String.fromCharCode(0xfeff);

/** Parse CSV text into a 2D string array */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let current = "";
  let inQuotes = false;
  let row: string[] = [];
  // Whether the field so far is nothing a quote could follow as text: a quote
  // opens a quoted field only at its start. In `5" pipe` it is an inch sign.
  let atStart = true;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"' && atStart) {
        inQuotes = true;
        atStart = false;
      } else if (ch === ",") {
        row.push(current);
        current = "";
        atStart = true;
      } else if (ch === "\n" || ch === "\r") {
        row.push(current);
        current = "";
        atStart = true;
        rows.push(row);
        row = [];
        if (ch === "\r" && text[i + 1] === "\n") i++;
      } else {
        current += ch;
        if (ch !== " " && ch !== BOM) atStart = false;
      }
    }
  }

  row.push(current);
  if (row.some((c) => c !== "")) rows.push(row);

  return rows;
}

/** Stringify a 2D array to CSV text */
export function stringifyCSV(data: string[][]): string {
  const bom = data[0]?.[0]?.startsWith(BOM) ? BOM : "";
  const rows = bom ? [[data[0][0].slice(1), ...data[0].slice(1)], ...data.slice(1)] : data;
  return bom + rows
    .map((row) =>
      row
        .map((cell) => {
          if (cell.includes(",") || cell.includes('"') || cell.includes("\n") || cell.includes("\r")) {
            return '"' + cell.replace(/"/g, '""') + '"';
          }
          return cell;
        })
        .join(","),
    )
    .join("\n");
}

/** What holy-sheet accepts as `decimals`. */
const MAX_DECIMALS = 10;

/** A number in full: `String()` turns to `1e-7` and `1e+21`, which read back as text. */
function plainNumber(n: number): string {
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(String(n));
  if (!m) return String(n);
  const digits = m[2] + (m[3] ?? "");
  const point = 1 + Number(m[4]);
  return m[1] + (point <= 0 ? "0." + "0".repeat(-point) + digits : digits.padEnd(point, "0"));
}

/** The text of a cell in a .csv: its value, never a rounded or decorated one. */
function csvText(cell: CellData | undefined): string {
  const value: CellValue = cell?.computedValue ?? cell?.value ?? null;
  if (value === null) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "string") return value;

  // The zeros of "3.00" are the decimal places it was read with. They are
  // written only where they say the same number.
  const decimals = cell?.format?.displayFormat === undefined ? (cell?.format?.decimals ?? 0) : 0;
  if (decimals > 0 && decimals <= MAX_DECIMALS && Math.abs(value) < 1e15) {
    const padded = value.toFixed(decimals);
    if (Number(padded) === value) return padded;
  }
  return plainNumber(value);
}

/**
 * A .csv field as a cell. It is a number only when writing that number gives the
 * field back, so an id ("007", twenty digits, "12E5") is never changed by opening
 * the file. "3.00" is 3 shown with two decimal places.
 */
function csvCell(field: string): CellData {
  const value = numberOfText(field);
  if (value === null) return { value: field };
  const fraction = /\.(\d*0)$/.exec(field);
  const cell: CellData = fraction ? { value, format: { decimals: fraction[1].length } } : { value };
  return csvText(cell) === field ? cell : { value: field };
}

/** Convert CSV text to a WorkbookData */
export function csvToWorkbook(csv: string, sheetName: string = "Sheet 1"): WorkbookData {
  const data = parseCSV(csv);
  const sheet = createEmptySheet("sheet-1", sheetName.trim() === "" ? "Sheet 1" : sheetName);

  for (let r = 0; r < data.length; r++) {
    for (let c = 0; c < data[r].length; c++) {
      const val = data[r][c];
      if (val === "") continue;
      const addr = toAddress(r, c);
      sheet.cells[addr] = csvCell(val);
    }
  }

  return { sheets: [sheet], activeSheetId: sheet.id };
}

/** Convert WorkbookData active sheet to CSV */
export function workbookToCSV(workbook: WorkbookData, sheetId?: string): string {
  const sheet = sheetId
    ? workbook.sheets.find((s) => s.id === sheetId)
    : workbook.sheets.find((s) => s.id === workbook.activeSheetId);

  if (!sheet) return "";

  // Find bounds
  let maxRow = 0;
  let maxCol = 0;
  for (const addr of Object.keys(sheet.cells)) {
    const match = addr.match(/^([A-Z]+)(\d+)$/);
    if (!match) continue;
    const col = match[1].split("").reduce((acc, ch) => acc * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    const row = parseInt(match[2], 10) - 1;
    maxRow = Math.max(maxRow, row);
    maxCol = Math.max(maxCol, col);
  }

  const data: string[][] = [];
  for (let r = 0; r <= maxRow; r++) {
    const row: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      const addr = toAddress(r, c);
      row.push(csvText(sheet.cells[addr]));
    }
    data.push(row);
  }

  return stringifyCSV(data);
}
