// Components
export { Spreadsheet, useSpreadsheet } from "./components/Spreadsheet";
export type { SpreadsheetProps, SpreadsheetContextValue, SpreadsheetContextMenuItem } from "./components/Spreadsheet";
export { Sheet } from "./components/Sheet/Sheet";
export type { SheetProps } from "./components/Sheet/Sheet";
export { SheetWorkbook } from "./components/SheetWorkbook/SheetWorkbook";
export type { SheetWorkbookProps } from "./components/SheetWorkbook/SheetWorkbook";

// An .xlsx in fancy-code's FileViewer (registerOfficeViewer), and the mapping
// from holy-sheet's read schema it uses.
export { WorkbookFileView } from "./components/WorkbookFileView";
export type { WorkbookFileViewProps } from "./components/WorkbookFileView";
export { workbookFromRead, isWorkbookRead } from "./utils/workbook-from-read";

// Types
export type {
  CellAddress, CellValue, CellData, CellFormat, CellBorder, CellComment, CellHighlight, CellHighlightMap, TextAlign,
  CellMap, ColumnWidths, MergedRegion, SheetData, WorkbookData,
  CellRange, SelectionState,
} from "./types";
export { createEmptyWorkbook, createEmptySheet } from "./types";

// Agent-driven live sync — controlled workbook state + debounced persist + Echo
// op-replay + status flag (the spreadsheet parallel of fancy-slides' useDeckSync).
export { useSheetSync } from "./hooks/use-sheet-sync";
export type {
  SheetSyncStatus, SheetSyncTransport, UseSheetSyncOptions, SheetSyncApi,
} from "./hooks/use-sheet-sync";
export { reduceWorkbook } from "./hooks/use-sheet-state";
export type { SheetOp } from "./types/op";

// Toolbar
export type { ToolbarButton } from "./components/Toolbar/SpreadsheetToolbar";

// Engine utilities
export { columnToLetter, letterToColumn, parseAddress, toAddress } from "./engine/cell-utils";
export { parseCSV, stringifyCSV, csvToWorkbook, workbookToCSV } from "./engine/csv";
// Display formatting — the grid's cell text and TEXT(), from the same format codes holy-sheet writes
export { formatCellValue, displayFormatCode, defaultDecimals } from "./engine/cell-display";
export { formatWithCode, currencySymbol } from "./engine/number-format";
export { registerFunction } from "./engine/formula/functions/registry";
export type { FormulaRangeFunction } from "./engine/formula/functions/registry";

// Formula engine — pure, React-free, Node-safe (headless recalc, SSR, exports, tests)
export { recalculateWorkbook, recalculateSheet } from "./engine/recalc";
export { lexFormula } from "./engine/formula/lexer";
export { parseFormula } from "./engine/formula/parser";
export { evaluateAST } from "./engine/formula/evaluator";
export type {
  CellValueGetter,
  RangeValueGetter,
  SheetCellValueGetter,
  SheetRangeValueGetter,
  EvaluatorContext,
} from "./engine/formula/evaluator";
export type { FormulaToken, FormulaTokenType, FormulaASTNode } from "./types/formula";
