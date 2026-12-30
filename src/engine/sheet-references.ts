import type { CellMap, SheetData, WorkbookData } from "../types/sheet";
import { sheetNamed } from "./date-results";
import { scanFormula } from "./formula/lexer";
import { sameSheetName } from "./sheet-names";

/**
 * What a sheet is called, wherever the workbook says it. Every way of renaming or
 * removing a sheet goes through `renameSheetIn` and `removeSheetFrom`: a formula
 * that keeps the old name reads nothing, and later reads whichever sheet gets
 * that name next.
 */

/** Gives a sheet another name, and with it every reference to that sheet. */
export function renameSheetIn(workbook: WorkbookData, sheetId: string, name: string): WorkbookData {
  const renamed = retarget(workbook, sheetId, name);
  return { ...renamed, sheets: renamed.sheets.map((s) => (s.id === sheetId ? { ...s, name } : s)) };
}

/**
 * Takes a sheet out. Every reference to it becomes `#REF!`, as in a spreadsheet
 * application. The sheet beside it becomes active when it was the active one.
 */
export function removeSheetFrom(workbook: WorkbookData, sheetId: string): WorkbookData {
  const without = retarget(workbook, sheetId, null);
  const sheets = without.sheets.filter((s) => s.id !== sheetId);
  return { ...without, sheets, activeSheetId: workbook.activeSheetId === sheetId ? sheets[0].id : workbook.activeSheetId };
}

/** The workbook with every reference to one sheet naming `name` instead, or `#REF!` for null. */
function retarget(workbook: WorkbookData, sheetId: string, name: string | null): WorkbookData {
  const old = workbook.sheets.find((s) => s.id === sheetId);
  // Of two sheets with one name (a host can pass that) a formula reads the first.
  if (!old || sheetNamed(workbook.sheets, old.name) !== old) return workbook;

  const inText = (text: string): string => replaceSheet(text, old.name, name);
  const { sheets, activeSheetId, ...carried } = workbook;
  return {
    ...(carriedOver(carried, inText) as object),
    activeSheetId,
    sheets: sheets.map((sheet): SheetData => {
      const { id, name: ownName, cells, columnWidths, mergedRegions, columnFilters, ...rest } = sheet;
      return { ...(carriedOver(rest, inText) as typeof rest), id, name: ownName, cells: inCells(cells, inText), columnWidths, mergedRegions, columnFilters };
    }),
  };
}

function inCells(cells: CellMap, inText: (text: string) => string): CellMap {
  let out = cells;
  for (const [address, cell] of Object.entries(cells)) {
    if (!cell.formula) continue;
    const formula = inText(cell.formula);
    if (formula === cell.formula) continue;
    if (out === cells) out = { ...cells };
    out[address] = { ...cell, formula };
  }
  return out;
}

/** A name a formula can hold without quotes, which is not also a cell (`Q1`, `R1C1`) or a value. */
const PLAIN_NAME = /^[\p{L}_][\p{L}\p{N}_.]*$/u;
const READS_AS_SOMETHING_ELSE = /^(?:[a-z]{1,3}\d+|r\d*(?:c\d*)?|c\d*|true|false)$/i;

function sheetPrefix(name: string, quoted: boolean): string {
  const plain = name.split(":").every((n) => PLAIN_NAME.test(n) && !READS_AS_SOMETHING_ELSE.test(n));
  return quoted || !plain ? `'${name.replace(/'/g, "''")}'!` : `${name}!`;
}

/** One formula, or one range, with a sheet's name replaced. Text inside string literals is left alone. */
function replaceSheet(text: string, from: string, to: string | null): string {
  if (!text.includes("!")) return text;
  let out = "";
  let done = 0;
  for (const span of scanFormula(text).sheets) {
    let name: string | null = null;
    if (sameSheetName(span.name, from)) {
      name = to;
    } else {
      // `One:Three!A1`, the same cell on several sheets.
      const ends = span.name.split(":");
      if (ends.length !== 2 || !ends.some((n) => sameSheetName(n, from))) continue;
      if (to !== null) name = ends.map((n) => (sameSheetName(n, from) ? to : n)).join(":");
    }
    out += text.slice(done, span.start) + (name === null ? "#REF!" : sheetPrefix(name, span.quoted));
    done = span.end;
  }
  return done === 0 ? text : out + text.slice(done);
}

const MAX_DEPTH = 12;
const FORMULA_KEY = /^formula\d?$/i;
const CELLS = /!(?:[A-Z]{1,3}\d+(?::[A-Z]{1,3}\d+)?|[A-Z]{1,3}:[A-Z]{1,3}|\d+:\d+)$/i;

/**
 * This package's model has cells and nothing else that names a sheet. A host may
 * keep more on the workbook or on a sheet, as holy-sheet's `read()` returns it:
 * chart ranges, the source of a dropdown, defined names, a print area. Those are
 * found by what they are, a text that is nothing but a reference (or a formula),
 * so a title that mentions a sheet stays as it is.
 */
function carriedOver(value: unknown, inText: (text: string) => string, key = "", depth = 0): unknown {
  if (typeof value === "string") {
    return value.startsWith("=") || FORMULA_KEY.test(key) || isReference(value) ? inText(value) : value;
  }
  if (depth > MAX_DEPTH || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    const items = value.map((item) => carriedOver(item, inText, key, depth + 1));
    return items.some((item, i) => item !== value[i]) ? items : value;
  }
  // A Date, a Map or a class of the host's is not a plain value to rebuild.
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  const entries = Object.entries(value).map(([k, v]) => [k, carriedOver(v, inText, k, depth + 1), v] as const);
  return entries.some(([, next, before]) => next !== before) ? Object.fromEntries(entries.map(([k, next]) => [k, next])) : value;
}

/** Whether a text is one reference to another sheet, or several with commas between them. */
function isReference(text: string): boolean {
  if (!text.includes("!")) return false;
  const { tokens, sheets } = scanFormula(text);
  if (sheets.length === 0) return false;
  let rest = "";
  let done = 0;
  for (const span of sheets) {
    rest += text.slice(done, span.start);
    done = span.end;
  }
  return (
    /^[\sA-Z\d$:,]*$/i.test(rest + text.slice(done)) &&
    tokens.every((t) => t.type === "comma" || ((t.type === "sheetCellRef" || t.type === "sheetRangeRef") && CELLS.test(t.value)))
  );
}
