import { useReducer, useCallback, useMemo } from "react";
import type { CellValue, CellData, CellFormat } from "../types/cell";
import type { WorkbookData, SheetData } from "../types/sheet";
import type { SelectionState, CellRange } from "../types/selection";
import { createEmptyWorkbook, createEmptySheet } from "../types/sheet";
import { parseAddress, toAddress } from "../engine/cell-utils";
import { freeSheetName, sheetNameProblem } from "../engine/sheet-names";
import { removeSheetFrom, renameSheetIn } from "../engine/sheet-references";
import { recalculateWorkbook } from "../engine/recalc";
import { mergeCellFormat } from "../engine/cell-format";
import { cellEditText, parseCellInput } from "../engine/cell-input";
import type { PastedCell } from "../engine/clipboard";

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export interface SpreadsheetState {
  workbook: WorkbookData;
  selection: SelectionState;
  editingCell: string | null;
  editValue: string;
  /** The text the edit opened with, or null when it was opened by typing over the cell. */
  editInitial: string | null;
  undoStack: WorkbookData[];
  redoStack: WorkbookData[];
}

function createInitialState(data?: WorkbookData): SpreadsheetState {
  const workbook = data ?? createEmptyWorkbook();
  return {
    workbook: recalculateWorkbook(workbook),
    selection: { activeCell: "A1", ranges: [{ start: "A1", end: "A1" }] },
    editingCell: null,
    editValue: "",
    editInitial: null,
    undoStack: [],
    redoStack: [],
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

type Action =
  | { type: "SET_CELL_VALUE"; address: string; value: string }
  | { type: "PASTE_CELLS"; address: string; rows: PastedCell[][] }
  | { type: "SET_CELL_FORMAT"; addresses: string[]; format: Partial<CellFormat> }
  | { type: "SET_SELECTION"; cell: string }
  | { type: "EXTEND_SELECTION"; cell: string }
  | { type: "ADD_SELECTION"; cell: string }
  | { type: "SELECT_RANGE"; start: string; end: string }
  | { type: "NAVIGATE"; direction: "up" | "down" | "left" | "right"; extend?: boolean }
  | { type: "START_EDIT"; value?: string }
  | { type: "UPDATE_EDIT"; value: string }
  | { type: "CONFIRM_EDIT" }
  | { type: "CANCEL_EDIT" }
  | { type: "RESIZE_COLUMN"; col: number; width: number }
  | { type: "ADD_SHEET" }
  | { type: "RENAME_SHEET"; sheetId: string; name: string }
  | { type: "DELETE_SHEET"; sheetId: string }
  | { type: "SET_ACTIVE_SHEET"; sheetId: string }
  | { type: "SET_FROZEN_ROWS"; count: number }
  | { type: "SET_FROZEN_COLS"; count: number }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "SET_WORKBOOK"; workbook: WorkbookData };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getActiveSheet(state: SpreadsheetState): SheetData {
  return state.workbook.sheets.find((s) => s.id === state.workbook.activeSheetId)!;
}

function updateActiveSheet(state: SpreadsheetState, updater: (sheet: SheetData) => SheetData): WorkbookData {
  return {
    ...state.workbook,
    sheets: state.workbook.sheets.map((s) =>
      s.id === state.workbook.activeSheetId ? updater(s) : s,
    ),
  };
}

function pushUndo(state: SpreadsheetState): { undoStack: WorkbookData[]; redoStack: WorkbookData[] } {
  const stack = [...state.undoStack, state.workbook];
  if (stack.length > 50) stack.shift();
  return { undoStack: stack, redoStack: [] };
}

/** A cell with text typed into it, or a value pasted into it; the same cell when that is no change. */
function enterInto(existing: CellData | undefined, input: PastedCell): CellData | undefined {
  // Nothing pasted clears a cell the way deleting its text does.
  const entry = typeof input === "string" || input.value !== null ? input : "";
  // The text the cell already stands for is not a change, and not an undo step:
  // text "007" given back as "007" stays the text it is.
  if (typeof entry === "string" ? entry === cellEditText(existing) : !existing?.formula && existing?.value === entry.value) return existing;

  const cell: CellData = typeof entry === "string" ? parseCellInput(entry, existing) : { value: entry.value };
  // Preserve existing format and meta
  if (existing?.format) cell.format = existing.format;
  if (existing?.meta) cell.meta = existing.meta;
  if (existing?.comment) cell.comment = existing.comment;
  return cell;
}

/** Enters cells into the active sheet, as one undo step, or none when nothing changes. */
function enterCells(state: SpreadsheetState, entries: [string, PastedCell][]): SpreadsheetState {
  const before = getActiveSheet(state).cells;
  const cells = { ...before };
  let changed = false;
  for (const [address, input] of entries) {
    const next = enterInto(cells[address], input);
    if (!next || next === cells[address]) continue;
    cells[address] = next;
    changed = true;
  }
  if (!changed) return state;

  // Recalculate ALL sheets: cross-sheet refs may depend on this.
  const workbook = recalculateWorkbook(updateActiveSheet(state, (s) => ({ ...s, cells })));
  return { ...state, workbook, ...pushUndo(state) };
}

/**
 * Puts what an open edit holds into its cell and closes it. An edit left as it
 * was opened changes nothing, also when the cell was changed by someone else in
 * the meantime.
 */
function commitEdit(state: SpreadsheetState): SpreadsheetState {
  if (!state.editingCell) return state;
  const next =
    state.editValue === state.editInitial
      ? state
      : reducer(state, { type: "SET_CELL_VALUE", address: state.editingCell, value: state.editValue });
  return { ...next, editingCell: null, editValue: "", editInitial: null };
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

function reducer(state: SpreadsheetState, action: Action): SpreadsheetState {
  switch (action.type) {
    case "SET_CELL_VALUE":
      return enterCells(state, [[action.address, action.value]]);

    case "PASTE_CELLS": {
      const { row, col } = parseAddress(action.address);
      return enterCells(
        state,
        action.rows.flatMap((cells, r) => cells.map((cell, c): [string, PastedCell] => [toAddress(row + r, col + c), cell])),
      );
    }

    case "SET_CELL_FORMAT": {
      const history = pushUndo(state);
      const workbook = updateActiveSheet(state, (s) => {
        const cells = { ...s.cells };
        for (const addr of action.addresses) {
          const existing = cells[addr] ?? { value: null };
          cells[addr] = { ...existing, format: mergeCellFormat(existing.format, action.format) };
        }
        return { ...s, cells };
      });
      return { ...state, workbook, ...history };
    }

    case "SET_SELECTION":
      // Clicking another cell keeps what was typed. The editor's own blur comes
      // too late: the edit is closed by then.
      return {
        ...commitEdit(state),
        selection: {
          activeCell: action.cell,
          ranges: [{ start: action.cell, end: action.cell }],
        },
      };

    case "EXTEND_SELECTION":
      return {
        ...state,
        selection: {
          ...state.selection,
          ranges: [
            { start: state.selection.activeCell, end: action.cell },
            ...state.selection.ranges.slice(1),
          ],
        },
      };

    case "ADD_SELECTION":
      return {
        ...state,
        selection: {
          activeCell: action.cell,
          ranges: [...state.selection.ranges, { start: action.cell, end: action.cell }],
        },
      };

    case "SELECT_RANGE":
      return {
        ...state,
        selection: {
          activeCell: action.start,
          ranges: [{ start: action.start, end: action.end }],
        },
      };

    case "NAVIGATE": {
      const { row, col } = parseAddress(state.selection.activeCell);
      let newRow = row;
      let newCol = col;
      switch (action.direction) {
        case "up": newRow = Math.max(0, row - 1); break;
        case "down": newRow = row + 1; break;
        case "left": newCol = Math.max(0, col - 1); break;
        case "right": newCol = col + 1; break;
      }
      const newAddr = toAddress(newRow, newCol);
      if (action.extend) {
        return {
          ...state,
          selection: {
            ...state.selection,
            ranges: [
              { start: state.selection.activeCell, end: newAddr },
              ...state.selection.ranges.slice(1),
            ],
          },
        };
      }
      return {
        ...commitEdit(state),
        selection: { activeCell: newAddr, ranges: [{ start: newAddr, end: newAddr }] },
      };
    }

    case "START_EDIT": {
      const sheet = getActiveSheet(state);
      const cell = sheet.cells[state.selection.activeCell];
      const text = cellEditText(cell);
      return {
        ...state,
        editingCell: state.selection.activeCell,
        editValue: action.value ?? text,
        editInitial: action.value === undefined ? text : null,
      };
    }

    case "UPDATE_EDIT":
      return { ...state, editValue: action.value };

    case "CONFIRM_EDIT": {
      if (!state.editingCell) return state;
      // Move down after confirm
      const { row, col } = parseAddress(state.editingCell);
      const nextAddr = toAddress(row + 1, col);
      return {
        ...commitEdit(state),
        selection: { activeCell: nextAddr, ranges: [{ start: nextAddr, end: nextAddr }] },
      };
    }

    case "CANCEL_EDIT":
      return { ...state, editingCell: null, editValue: "", editInitial: null };

    case "RESIZE_COLUMN": {
      const workbook = updateActiveSheet(state, (s) => ({
        ...s,
        columnWidths: { ...s.columnWidths, [action.col]: Math.max(30, action.width) },
      }));
      return { ...state, workbook };
    }

    case "ADD_SHEET": {
      const sheets = state.workbook.sheets;
      // Two sheets added in one millisecond would share the time.
      let stamp = Date.now();
      while (sheets.some((s) => s.id === `sheet-${stamp}`)) stamp++;
      const id = `sheet-${stamp}`;
      const sheet = createEmptySheet(id, freeSheetName(sheets.map((s) => s.name)));
      return {
        ...state,
        // A step of its own: undoing a rename before it must not take the sheet too.
        ...pushUndo(state),
        workbook: {
          ...state.workbook,
          sheets: [...state.workbook.sheets, sheet],
          activeSheetId: id,
        },
      };
    }

    case "RENAME_SHEET": {
      if (state.workbook.sheets.find((s) => s.id === action.sheetId)?.name === action.name) return state;
      // A formula could not tell two sheets of one name apart: the old name stays.
      if (sheetNameProblem(state.workbook.sheets, action.sheetId, action.name) !== null) return state;
      // A formula still being typed names the sheet too.
      const committed = commitEdit(state);
      return {
        ...committed,
        workbook: recalculateWorkbook(renameSheetIn(committed.workbook, action.sheetId, action.name)),
        ...pushUndo(committed),
      };
    }

    case "DELETE_SHEET": {
      const { sheets } = state.workbook;
      if (sheets.length <= 1 || !sheets.some((s) => s.id === action.sheetId)) return state;
      const committed = commitEdit(state);
      return {
        ...committed,
        workbook: recalculateWorkbook(removeSheetFrom(committed.workbook, action.sheetId)),
        ...pushUndo(committed),
      };
    }

    case "SET_ACTIVE_SHEET": {
      const committed = commitEdit(state);
      return {
        ...committed,
        // Only the active sheet: `sheets` stays the same object, which is how the
        // component knows that nothing was edited.
        workbook: committed.workbook.activeSheetId === action.sheetId ? committed.workbook : { ...committed.workbook, activeSheetId: action.sheetId },
        selection: { activeCell: "A1", ranges: [{ start: "A1", end: "A1" }] },
      };
    }

    case "SET_FROZEN_ROWS": {
      const workbook = updateActiveSheet(state, (s) => ({
        ...s, frozenRows: Math.max(0, action.count),
      }));
      return { ...state, workbook };
    }

    case "SET_FROZEN_COLS": {
      const workbook = updateActiveSheet(state, (s) => ({
        ...s, frozenCols: Math.max(0, action.count),
      }));
      return { ...state, workbook };
    }

    case "UNDO": {
      if (state.undoStack.length === 0) return state;
      const prev = state.undoStack[state.undoStack.length - 1];
      return {
        ...state,
        workbook: prev,
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack, state.workbook],
      };
    }

    case "REDO": {
      if (state.redoStack.length === 0) return state;
      const next = state.redoStack[state.redoStack.length - 1];
      return {
        ...state,
        workbook: next,
        undoStack: [...state.undoStack, state.workbook],
        redoStack: state.redoStack.slice(0, -1),
      };
    }

    case "SET_WORKBOOK":
      // Recalculate so externally-synced formula cells (server round-trips,
      // agent-bridge tool updates, prop-driven snapshots) evaluate — same as
      // createInitialState and SET_CELL_VALUE. Without this they render blank.
      return { ...state, workbook: recalculateWorkbook(action.workbook) };

    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useSpreadsheetStore(initialData?: WorkbookData) {
  const [state, dispatch] = useReducer(reducer, initialData, (data) => createInitialState(data));

  const actions = useMemo(() => ({
    setCellValue: (address: string, value: string) => dispatch({ type: "SET_CELL_VALUE", address, value }),
    _pasteCells: (address: string, rows: PastedCell[][]) => dispatch({ type: "PASTE_CELLS", address, rows }),
    setCellFormat: (addresses: string[], format: Partial<CellFormat>) => dispatch({ type: "SET_CELL_FORMAT", addresses, format }),
    setSelection: (cell: string) => dispatch({ type: "SET_SELECTION", cell }),
    extendSelection: (cell: string) => dispatch({ type: "EXTEND_SELECTION", cell }),
    addSelection: (cell: string) => dispatch({ type: "ADD_SELECTION", cell }),
    selectRange: (start: string, end: string) => dispatch({ type: "SELECT_RANGE", start, end }),
    navigate: (direction: "up" | "down" | "left" | "right", extend?: boolean) => dispatch({ type: "NAVIGATE", direction, extend }),
    startEdit: (value?: string) => dispatch({ type: "START_EDIT", value }),
    updateEdit: (value: string) => dispatch({ type: "UPDATE_EDIT", value }),
    confirmEdit: () => dispatch({ type: "CONFIRM_EDIT" }),
    cancelEdit: () => dispatch({ type: "CANCEL_EDIT" }),
    resizeColumn: (col: number, width: number) => dispatch({ type: "RESIZE_COLUMN", col, width }),
    addSheet: () => dispatch({ type: "ADD_SHEET" }),
    renameSheet: (sheetId: string, name: string) => dispatch({ type: "RENAME_SHEET", sheetId, name }),
    deleteSheet: (sheetId: string) => dispatch({ type: "DELETE_SHEET", sheetId }),
    setFrozenRows: (count: number) => dispatch({ type: "SET_FROZEN_ROWS", count }),
    setFrozenCols: (count: number) => dispatch({ type: "SET_FROZEN_COLS", count }),
    setActiveSheet: (sheetId: string) => dispatch({ type: "SET_ACTIVE_SHEET", sheetId }),
    undo: () => dispatch({ type: "UNDO" }),
    redo: () => dispatch({ type: "REDO" }),
    setWorkbook: (workbook: WorkbookData) => dispatch({ type: "SET_WORKBOOK", workbook }),
  }), []);

  return { state, actions };
}
