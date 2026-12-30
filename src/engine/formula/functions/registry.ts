import type { CellValue } from "../../../types/cell";

export type FormulaFunction = (...args: CellValue[]) => CellValue;
export type FormulaRangeFunction = (args: CellValue[][]) => CellValue;

/**
 * How a function that works on numbers takes dates. `"values"`: a date cell is its
 * serial, and so is ISO date text that is not a cell's (`SUM("2024-01-01")`,
 * `SUM(IF(A1>0, A1))`). `"cells"`: the date cells only, for a function that reads
 * a criterion as it was written. Left out, a date cell is its text.
 */
export type DateArguments = "values" | "cells";

interface FunctionEntry {
  fn: FormulaRangeFunction;
  dates?: DateArguments;
}

const functionRegistry = new Map<string, FunctionEntry>();

export function registerFunction(name: string, fn: FormulaRangeFunction, dates?: DateArguments): void {
  functionRegistry.set(name.toUpperCase(), { fn, dates });
}

export function getFunction(name: string): FunctionEntry | undefined {
  return functionRegistry.get(name.toUpperCase());
}
