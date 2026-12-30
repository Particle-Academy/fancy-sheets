import type { FormulaASTNode } from "../../types/formula";
import type { CellValue } from "../../types/cell";
import { getFunction } from "./functions/registry";
import { serialOfIso } from "../serial-date";
import { parseAddress, toAddress } from "../cell-utils";

// Import side-effect function registrations
import "./functions/math";
import "./functions/text";
import "./functions/logic";
import "./functions/conditional";
import "./functions/lookup";
import "./functions/datetime";
import "./functions/info";

/** A value as arithmetic and comparison see it: a date cell's ISO text is its serial. */
function toNumber(value: CellValue): number {
  if (typeof value === "number") return value;
  return (typeof value === "string" ? serialOfIso(value) : null) ?? Number(value);
}

/** `=`: a date held as text equals the same date as a serial. */
function isEqual(left: CellValue, right: CellValue): boolean {
  if (typeof left === "number" && typeof right === "string") return left === serialOfIso(right);
  if (typeof left === "string" && typeof right === "number") return serialOfIso(left) === right;
  return left === right;
}

const ERRORS: ReadonlySet<CellValue> = new Set(["#REF!", "#N/A", "#VALUE!", "#DIV/0!", "#NAME?", "#NUM!", "#NULL!", "#CIRC!", "#ERROR!"]);

/** Functions that ask whether a value is an error, or give another one for it. */
const TAKES_ERRORS = /^(?:IS[A-Z]+|IFERROR|IFNA|TYPE)$/;
/** Functions that return one of their arguments: only the one that decides counts. */
const CHOOSES = new Set(["IF", "IFBLANK", "SWITCH", "CHOOSE"]);
/** Functions that look through cells: an error in one of the cells is not the result. */
const LOOKS_THROUGH = /^(?:COUNT|[A-Z]+IFS?|[VH]LOOKUP|INDEX|MATCH|ROWS?|COLUMNS?)$/;

/**
 * Whether an argument refers to a sheet or a cell that is gone, which makes the
 * result `#REF!`. Passed over, as text is, it left a total that looks real.
 */
function hasLostReference(name: string, args: CellValue[][]): boolean {
  if (TAKES_ERRORS.test(name)) return false;
  if (CHOOSES.has(name)) return args[0]?.[0] === "#REF!";
  if (LOOKS_THROUGH.test(name)) return args.some((arg) => arg.length === 1 && arg[0] === "#REF!");
  return args.some((arg) => arg.includes("#REF!"));
}

export type CellValueGetter = (address: string) => CellValue;
export type RangeValueGetter = (start: string, end: string) => CellValue[];
export type SheetCellValueGetter = (sheetName: string, address: string) => CellValue;
export type SheetRangeValueGetter = (sheetName: string, start: string, end: string) => CellValue[];

export interface EvaluatorContext {
  getCellValue: CellValueGetter;
  getRangeValues: RangeValueGetter;
  getSheetCellValue?: SheetCellValueGetter;
  getSheetRangeValues?: SheetRangeValueGetter;
  /** The same cells with each date as its serial, for the functions that add, count and compare numbers. */
  numbers?: Omit<EvaluatorContext, "numbers">;
}

export function evaluateAST(
  node: FormulaASTNode,
  getCellValue: CellValueGetter,
  getRangeValues: RangeValueGetter,
  ctx?: Omit<EvaluatorContext, "getCellValue" | "getRangeValues">,
): CellValue {
  switch (node.type) {
    case "number":
      return node.value;
    case "string":
      return node.value;
    case "boolean":
      return node.value;

    case "cellRef":
      return getCellValue(node.address);

    case "rangeRef": {
      const vals = getRangeValues(node.start, node.end);
      return vals[0] ?? null;
    }

    case "sheetCellRef": {
      if (!ctx?.getSheetCellValue) return "#REF!";
      return ctx.getSheetCellValue(node.sheet, node.address);
    }

    case "sheetRangeRef": {
      if (!ctx?.getSheetRangeValues) return "#REF!";
      const vals = ctx.getSheetRangeValues(node.sheet, node.start, node.end);
      return vals[0] ?? null;
    }

    case "functionCall": {
      const entry = getFunction(node.name);
      if (!entry) return `#NAME?`;

      // What the arguments that are cells read from; every other one is a result.
      const cells: EvaluatorContext = (entry.dates && ctx?.numbers) || { ...ctx, getCellValue, getRangeValues };
      const argValues: CellValue[][] = node.args.map((arg) => {
        if (arg.type === "rangeRef") {
          return cells.getRangeValues(arg.start, arg.end);
        }
        if (arg.type === "sheetRangeRef") {
          if (!cells.getSheetRangeValues) return ["#REF!" as CellValue];
          return cells.getSheetRangeValues(arg.sheet, arg.start, arg.end);
        }
        if (arg.type === "cellRef" || arg.type === "sheetCellRef") {
          return [evaluateAST(arg, cells.getCellValue, cells.getRangeValues, cells)];
        }
        const val = evaluateAST(arg, getCellValue, getRangeValues, ctx);
        return [entry.dates === "values" && typeof val === "string" ? (serialOfIso(val) ?? val) : val];
      });

      if (hasLostReference(node.name.toUpperCase(), argValues)) return "#REF!";

      try {
        return entry.fn(argValues);
      } catch {
        return "#ERROR!";
      }
    }

    case "binaryOp": {
      const left = evaluateAST(node.left, getCellValue, getRangeValues, ctx);
      const right = evaluateAST(node.right, getCellValue, getRangeValues, ctx);

      // An error is the result, whatever is done with it.
      if (ERRORS.has(left)) return left;
      if (ERRORS.has(right)) return right;

      const lNum = toNumber(left);
      const rNum = toNumber(right);

      switch (node.operator) {
        case "+": return (isNaN(lNum) || isNaN(rNum)) ? "#VALUE!" : lNum + rNum;
        case "-": return (isNaN(lNum) || isNaN(rNum)) ? "#VALUE!" : lNum - rNum;
        case "*": return (isNaN(lNum) || isNaN(rNum)) ? "#VALUE!" : lNum * rNum;
        case "/": return rNum === 0 ? "#DIV/0!" : (isNaN(lNum) || isNaN(rNum)) ? "#VALUE!" : lNum / rNum;
        case "^": return (isNaN(lNum) || isNaN(rNum)) ? "#VALUE!" : Math.pow(lNum, rNum);
        case "&": return String(left ?? "") + String(right ?? "");
        case "=": return isEqual(left, right);
        case "<>": return !isEqual(left, right);
        case "<": return lNum < rNum;
        case ">": return lNum > rNum;
        case "<=": return lNum <= rNum;
        case ">=": return lNum >= rNum;
        default: return "#ERROR!";
      }
    }

    case "unaryOp": {
      const operand = evaluateAST(node.operand, getCellValue, getRangeValues, ctx);
      if (ERRORS.has(operand)) return operand;
      const num = toNumber(operand);
      if (isNaN(num)) return "#VALUE!";
      return node.operator === "-" ? -num : num;
    }

    default:
      return "#ERROR!";
  }
}
