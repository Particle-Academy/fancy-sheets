import type { CellData, CellValue } from "../types/cell";

/** The text an editor opens with for a cell: what the user would type to get it. */
export function cellEditText(cell: CellData | undefined): string {
  if (!cell) return "";
  if (cell.formula) return "=" + cell.formula;
  if (cell.value === null || cell.value === undefined) return "";
  if (typeof cell.value === "boolean") return cell.value ? "TRUE" : "FALSE";
  return String(cell.value);
}

// Typed text can be any length: no two parts of this can match the same digits.
const NUMBER = /^([+-]?)(\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

/** Whether text is laid out as a number, TRUE/FALSE or a formula, whatever it is read as. */
function looksLikeValue(text: string): boolean {
  const t = text.trim();
  return text.startsWith("=") || NUMBER.test(t) || /^(true|false)$/i.test(t);
}

/**
 * The number a text stands for, or null when it is not one or when the number
 * would lose part of it: the zeros of "007", the plus of "+15550100", the last
 * digits of a whole number over 15 digits, which is all a spreadsheet number holds.
 */
export function numberOfText(text: string): number | null {
  const t = text.trim();
  const m = NUMBER.exec(t);
  if (!m || m[1] === "+" || /^0\d/.test(m[2])) return null;
  if (/^\d+$/.test(m[2]) && m[2] === t.slice(m[1].length) && m[2].length > 15) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * What typing `text` into a cell means: a number, TRUE/FALSE, a formula, or the
 * text itself. Text stays text in a cell formatted as text, a formula too, and
 * in a cell that already held a number, TRUE/FALSE or a formula as text: "007"
 * edited to "0078" is still an id. Clear such a cell first to type a number or a
 * formula into it.
 */
export function parseCellInput(text: string, cell: CellData | undefined): Pick<CellData, "value" | "formula" | "computedValue"> {
  const heldText = !cell?.formula && typeof cell?.value === "string" && looksLikeValue(cell.value);
  if (cell?.format?.displayFormat === "text" || heldText) return { value: text };

  if (text.startsWith("=") && text.length > 1) return { value: text, formula: text.slice(1), computedValue: null };

  const t = text.trim();
  if (/^(true|false)$/i.test(t)) return { value: t.length === 4 };
  return { value: (numberOfText(text) ?? text) as CellValue };
}
