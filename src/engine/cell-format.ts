import type { CellFormat } from "../types/cell";
import { codeWithDecimals } from "./number-format";

/**
 * A format set on top of a cell's own. A `displayFormat` and a `formatCode` are
 * two answers to one question, so setting either drops the other, and a number
 * of decimal places on a cell shown by a code changes the code.
 */
export function mergeCellFormat(existing: CellFormat | undefined, patch: Partial<CellFormat>): CellFormat {
  const next: CellFormat = { ...existing, ...patch };
  if (patch.displayFormat !== undefined) {
    if (patch.formatCode === undefined) delete next.formatCode;
  } else if (patch.formatCode !== undefined) {
    delete next.displayFormat;
  } else if (patch.decimals !== undefined && next.displayFormat === undefined && next.formatCode !== undefined) {
    next.formatCode = codeWithDecimals(next.formatCode, patch.decimals);
    if (existing?.decimals === undefined) delete next.decimals;
    else next.decimals = existing.decimals;
  }
  return next;
}
