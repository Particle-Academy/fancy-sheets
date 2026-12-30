import type { CellData, CellValue } from "../types/cell";
import type { CellMap } from "../types/sheet";
import type { CellRange } from "../types/selection";
import { parseAddress, toAddress, normalizeRange } from "./cell-utils";

/** What a cell shows, which is what copying it takes: a formula's result, not the formula. */
function copiedValue(cell: CellData | undefined): CellValue {
  if (!cell) return null;
  return cell.computedValue ?? (cell.formula ? null : (cell.value ?? null));
}

function valuesOf(cells: CellMap, range: CellRange): CellValue[][] {
  const norm = normalizeRange(range.start, range.end);
  const s = parseAddress(norm.start);
  const e = parseAddress(norm.end);
  const rows: CellValue[][] = [];

  for (let r = s.row; r <= e.row; r++) {
    const cols: CellValue[] = [];
    for (let c = s.col; c <= e.col; c++) cols.push(copiedValue(cells[toAddress(r, c)]));
    rows.push(cols);
  }

  return rows;
}

const toTSV = (rows: CellValue[][]) => rows.map((cols) => cols.map((v) => (v === null ? "" : String(v))).join("\t")).join("\n");

/** Serialize a cell range to TSV string */
export function cellsToTSV(cells: CellMap, range: CellRange): string {
  return toTSV(valuesOf(cells, range));
}

/** One pasted cell: text to read as typed text is, or a value to take as it is. */
export type PastedCell = string | { value: CellValue };

const lf = (text: string) => text.replace(/\r\n?/g, "\n");

// The clipboard holds text, which cannot say that "12" or "=A1" was text. What
// was copied here last is remembered, for as long as the clipboard still has it.
let lastCopy: { text: string; values: CellValue[][] } | null = null;

/** The text to put on the clipboard for a range, remembering what it stands for. */
export function copyCells(cells: CellMap, range: CellRange): string {
  const values = valuesOf(cells, range);
  const text = toTSV(values);
  lastCopy = { text: lf(text), values };
  return text;
}

/** What pasting clipboard text gives: the cells copied here, or text from elsewhere. */
export function pastedCells(text: string): PastedCell[][] {
  // Windows gives the lines back with its own line ends.
  if (lastCopy && lastCopy.text === lf(text)) return lastCopy.values.map((row) => row.map((value) => ({ value })));
  return tsvToCells(text).values;
}

/** Parse TSV string into cell data. A line end after the last row is not another row. */
export function tsvToCells(tsv: string): { values: string[][]; rows: number; cols: number } {
  const lines = lf(tsv).split("\n");
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  const values = lines.map((line) => line.split("\t"));
  const rows = values.length;
  const cols = Math.max(...values.map((v) => v.length));
  return { values, rows, cols };
}
