import type { CellValue } from "../types/cell";
import type { WorkbookData, SheetData } from "../types/sheet";
import { expandRange } from "./cell-utils";
import { numericValueOf, sheetNamed } from "./date-results";
import { lexFormula } from "./formula/lexer";
import { parseFormula } from "./formula/parser";
import { evaluateAST } from "./formula/evaluator";
import { buildDependencyGraph, detectCircularRefs, getRecalculationOrder } from "./formula/dependency-graph";

/**
 * Recalculate every formula cell in a workbook, resolving cross-sheet
 * references. Pure — no React, no DOM — so it runs headless in Node for SSR,
 * snapshots, export pipelines, and tests. Returns the same workbook when it has
 * no formulas; otherwise a new one with each formula's `computedValue` populated.
 */
export function recalculateWorkbook(workbook: WorkbookData): WorkbookData {
  // Plain uploads can contain millions of cells. Inspect each own cell at most
  // once, without allocating Object.entries arrays or building empty graphs.
  const hasFormula = workbook.sheets.some((sheet) => {
    for (const address in sheet.cells) {
      if (Object.prototype.hasOwnProperty.call(sheet.cells, address) && sheet.cells[address].formula) return true;
    }
    return false;
  });
  if (!hasFormula) return workbook;

  // Recalculate sequentially so cross-sheet refs see already-computed values
  const recalculated: SheetData[] = [];
  for (const sheet of workbook.sheets) {
    recalculated.push(recalculateSheet(sheet, recalculated));
  }
  // Then again with ALL sheets computed, for references to a later sheet, until
  // nothing changes: a summary that reads a sheet that reads a sheet needs one
  // pass for each step. The limit is for sheets that refer to each other in a
  // circle, and for results that are new every time (NOW, RAND).
  let sheets = recalculated;
  for (let pass = 0; pass < (sheets.length > 1 ? MAX_PASSES : 1); pass++) {
    const next = sheets.map((sheet) => recalculateSheet(sheet, sheets));
    const settled = next.every((sheet, i) => sameResults(sheet, sheets[i]));
    sheets = next;
    if (settled) break;
  }
  return { ...workbook, sheets };
}

const MAX_PASSES = 10;

function sameResults(a: SheetData, b: SheetData): boolean {
  if (a === b) return true;
  for (const addr in a.cells) {
    if (a.cells[addr] !== b.cells[addr] && !Object.is(a.cells[addr].computedValue, b.cells[addr]?.computedValue)) return false;
  }
  return true;
}

/**
 * Recalculate all formula cells in a single sheet, with optional cross-sheet
 * reference support when `allSheets` is supplied. Pure.
 */
export function recalculateSheet(sheet: SheetData, allSheets?: SheetData[]): SheetData {
  const graph = buildDependencyGraph(sheet.cells);
  if (graph.size === 0) return sheet;

  const circular = detectCircularRefs(graph);
  const order = getRecalculationOrder(graph);
  const cells = { ...sheet.cells };

  const getCellValue = (addr: string): CellValue => {
    const c = cells[addr];
    if (!c) return null;
    if (c.formula && c.computedValue !== undefined) return c.computedValue;
    return c.value;
  };

  const getRangeValues = (startAddr: string, endAddr: string): CellValue[] => {
    const addresses = expandRange(startAddr, endAddr);
    return addresses.map(getCellValue);
  };

  // Cross-sheet getters
  const getSheetCellValue = (sheetName: string, addr: string): CellValue => {
    if (!allSheets) return "#REF!";
    const target = sheetNamed(allSheets, sheetName);
    if (!target) return "#REF!";
    const c = target.cells[addr];
    if (!c) return null;
    if (c.formula && c.computedValue !== undefined) return c.computedValue;
    return c.value;
  };

  const getSheetRangeValues = (sheetName: string, startAddr: string, endAddr: string): CellValue[] => {
    const target = allSheets && sheetNamed(allSheets, sheetName);
    if (!target) return ["#REF!"];
    const addresses = expandRange(startAddr, endAddr);
    return addresses.map((a) => {
      const c = target.cells[a];
      if (!c) return null;
      if (c.formula && c.computedValue !== undefined) return c.computedValue;
      return c.value;
    });
  };

  // The same cells for the functions that add, count and compare: a date cell is
  // its serial there, as in a spreadsheet application, where it holds that number.
  const getNumber = (addr: string): CellValue => numericValueOf(cells[addr], cells, allSheets ?? []);
  const numbers = {
    getCellValue: getNumber,
    getRangeValues: (start: string, end: string): CellValue[] => expandRange(start, end).map(getNumber),
    getSheetCellValue: (name: string, addr: string): CellValue => {
      const target = allSheets && sheetNamed(allSheets, name);
      return target ? numericValueOf(target.cells[addr], target.cells, allSheets) : "#REF!";
    },
    getSheetRangeValues: (name: string, start: string, end: string): CellValue[] => {
      const target = allSheets && sheetNamed(allSheets, name);
      return target ? expandRange(start, end).map((a) => numericValueOf(target.cells[a], target.cells, allSheets)) : ["#REF!"];
    },
  };

  const ctx = { getSheetCellValue, getSheetRangeValues, numbers };

  for (const addr of order) {
    const cell = cells[addr];
    if (!cell?.formula) continue;

    if (circular.has(addr)) {
      cells[addr] = { ...cell, computedValue: "#CIRC!" };
      continue;
    }

    try {
      const tokens = lexFormula(cell.formula);
      const ast = parseFormula(tokens);
      const result = evaluateAST(ast, getCellValue, getRangeValues, ctx);
      cells[addr] = { ...cell, computedValue: result };
    } catch {
      cells[addr] = { ...cell, computedValue: "#ERROR!" };
    }
  }

  return { ...sheet, cells };
}
