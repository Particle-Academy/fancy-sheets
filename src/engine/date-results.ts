import type { CellData, CellFormat, CellValue } from "../types/cell";
import type { FormulaASTNode } from "../types/formula";
import type { CellMap, SheetData } from "../types/sheet";
import { parseAddress, toAddress } from "./cell-utils";
import { lexFormula } from "./formula/lexer";
import { parseFormula } from "./formula/parser";
import { dateKindOfCode } from "./number-format";
import { serialOfIso } from "./serial-date";
import { sameSheetName } from "./sheet-names";

/** How a date is shown: what a formula that returns someone else's date takes over. */
export type DateFormat = Pick<CellFormat, "displayFormat" | "formatCode">;

/** How far a chain of references is followed. References in a circle end here. */
const MAX_DEPTH = 500;
const MAX_PARSED = 2000;
const parsed = new Map<string, FormulaASTNode | null>();

function astOf(formula: string): FormulaASTNode | null {
  let ast = parsed.get(formula);
  if (ast === undefined) {
    try {
      ast = parseFormula(lexFormula(formula));
    } catch {
      ast = null;
    }
    if (parsed.size >= MAX_PARSED) parsed.clear();
    parsed.set(formula, ast);
  }
  return ast;
}

const resultOf = (cell: CellData): CellValue => (cell.formula && cell.computedValue !== undefined ? cell.computedValue : cell.value);

/**
 * How a cell shows a date, or null when it does not hold one. Its own format
 * decides. A formula with none returns a date when it is a reference to one
 * (`=A1`) or the first or last of several (`MIN`, `MAX`), and then it is shown
 * as those are, which is the format a spreadsheet application gives such a cell.
 * Text that only looks like a date is not one.
 */
export function dateFormatOf(cell: CellData | undefined, cells: CellMap, sheets: SheetData[], depth = 0): DateFormat | null {
  if (!cell || depth > MAX_DEPTH) return null;
  const { displayFormat, formatCode, decimals } = cell.format ?? {};
  if (displayFormat === "date" || displayFormat === "datetime") return formatCode === undefined ? { displayFormat } : { displayFormat, formatCode };
  if (displayFormat === undefined && formatCode !== undefined) {
    const kind = dateKindOfCode(formatCode);
    return kind === null ? null : { displayFormat: kind, formatCode };
  }
  if ((displayFormat !== undefined && displayFormat !== "auto") || decimals !== undefined || !cell.formula) return null;
  return formatOfNode(astOf(cell.formula), cells, sheets, depth + 1);
}

function formatOfNode(node: FormulaASTNode | null, cells: CellMap, sheets: SheetData[], depth: number): DateFormat | null {
  switch (node?.type) {
    case "cellRef":
      return dateFormatOf(cells[node.address], cells, sheets, depth);
    case "sheetCellRef": {
      const target = sheetNamed(sheets, node.sheet);
      return target ? dateFormatOf(target.cells[node.address], target.cells, sheets, depth) : null;
    }
    case "functionCall":
      switch (node.name.toUpperCase()) {
        case "TODAY":
        case "DATE":
        case "EDATE":
          return { displayFormat: "date" };
        case "NOW":
          return { displayFormat: "datetime" };
        case "MIN":
        case "MAX":
          return firstFormat(node.args, cells, sheets, depth);
        case "MINIFS":
        case "MAXIFS":
          return firstFormat(node.args.slice(0, 1), cells, sheets, depth);
        default:
          return null;
      }
    default:
      return null;
  }
}

/** The format of the first number or date in the arguments: headings and blanks are passed over. */
function firstFormat(args: FormulaASTNode[], cells: CellMap, sheets: SheetData[], depth: number): DateFormat | null {
  for (const arg of args) {
    if (arg.type !== "rangeRef" && arg.type !== "sheetRangeRef" && arg.type !== "cellRef" && arg.type !== "sheetCellRef") {
      return formatOfNode(arg, cells, sheets, depth);
    }
    const from = "sheet" in arg ? sheetNamed(sheets, arg.sheet)?.cells : cells;
    if (!from) continue;
    const [a, b] = "address" in arg ? [arg.address, arg.address] : [arg.start, arg.end];
    const start = parseAddress(a);
    const end = parseAddress(b);
    for (let r = Math.min(start.row, end.row); r <= Math.max(start.row, end.row); r++) {
      for (let c = Math.min(start.col, end.col); c <= Math.max(start.col, end.col); c++) {
        const cell = from[toAddress(r, c)];
        if (!cell) continue;
        const value = resultOf(cell);
        if (typeof value !== "number" && !(typeof value === "string" && serialOfIso(value) !== null)) continue;
        const format = dateFormatOf(cell, from, sheets, depth);
        if (format !== null || typeof value === "number") return format;
      }
    }
  }
  return null;
}

/** The sheet a formula means by a name, in any letter case. Its id does too, when no sheet has that name. */
export function sheetNamed(sheets: SheetData[], name: string): SheetData | undefined {
  return sheets.find((s) => s.name === name) ?? sheets.find((s) => sameSheetName(s.name, name)) ?? sheets.find((s) => s.id === name);
}

/** A cell's value for a function that adds, counts or compares numbers: a date is its serial. */
export function numericValueOf(cell: CellData | undefined, cells: CellMap, sheets: SheetData[]): CellValue {
  if (!cell) return null;
  const value = resultOf(cell);
  if (typeof value !== "string") return value;
  const serial = serialOfIso(value);
  return serial !== null && dateFormatOf(cell, cells, sheets) !== null ? serial : value;
}
