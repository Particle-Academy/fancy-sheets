import { useEffect, useRef, useCallback } from "react";
import { useSpreadsheet } from "../Spreadsheet/Spreadsheet.context";
import { parseAddress } from "../../engine/cell-utils";

export function CellEditor() {
  const {
    editingCell,
    editValue,
    updateEdit,
    confirmEdit,
    cancelEdit,
    getColumnWidth,
    rowHeight,
  } = useSpreadsheet();

  const inputRef = useRef<HTMLInputElement>(null);
  const mountedAt = useRef(0);

  useEffect(() => {
    if (editingCell && inputRef.current) {
      mountedAt.current = Date.now();
      inputRef.current.focus();
    }
  }, [editingCell]);

  const handleBlur = useCallback(() => {
    // Ignore blur within 100ms of mount to avoid double-click race condition
    if (Date.now() - mountedAt.current < 100) return;
    confirmEdit();
  }, [confirmEdit]);

  if (!editingCell) return null;

  const { col } = parseAddress(editingCell);
  const width = getColumnWidth(col);

  // The input goes away with the edit. Without this the focus falls to the page,
  // and the next arrow key, Enter or typed value reaches nothing.
  const backToGrid = () =>
    inputRef.current?.closest<HTMLElement>("[data-fancy-sheets-grid]")?.focus({ preventScroll: true });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      confirmEdit();
      backToGrid();
    } else if (e.key === "Escape") {
      // Load-bearing: a full-screen workbook leaves on an Escape nobody has
      // handled. This one cancels the edit and must do nothing else.
      e.preventDefault();
      cancelEdit();
      backToGrid();
    } else if (e.key === "Tab") {
      e.preventDefault();
      confirmEdit();
      backToGrid();
    }
  };

  return (
    <input
      ref={inputRef}
      data-fancy-sheets-cell-editor=""
      className="absolute z-20 border-2 border-[color:var(--fancy-p-info-500,var(--color-blue-500))] bg-[color:var(--fancy-surface,var(--color-white))] text-[color:var(--fancy-text,inherit)] px-1 text-[13px] outline-none dark:bg-[color:var(--fancy-surface-muted-dark,var(--color-zinc-800))] dark:text-[color:var(--fancy-text-dark,var(--color-zinc-100))]"
      style={{ width: Math.max(width, 60), height: rowHeight }}
      value={editValue}
      onChange={(e) => updateEdit(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
    />
  );
}

CellEditor.displayName = "CellEditor";
