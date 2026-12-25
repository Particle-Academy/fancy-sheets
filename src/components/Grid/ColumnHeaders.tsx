import { useCallback } from "react";
import { cn } from "@particle-academy/react-fancy";
import { useSpreadsheet } from "../Spreadsheet/Spreadsheet.context";
import { columnToLetter, toAddress, parseAddress } from "../../engine/cell-utils";
import { ColumnResizeHandle } from "./ColumnResizeHandle";

export function ColumnHeaders() {
  const { columnCount, rowCount, rowHeight, getColumnWidth, selection, selectRange, _isDragging } = useSpreadsheet();

  const handleColumnMouseDown = useCallback(
    (colIdx: number, e: React.MouseEvent) => {
      if (e.button !== 0) return;
      if (e.shiftKey) {
        const activeCol = parseAddress(selection.activeCell).col;
        const minCol = Math.min(activeCol, colIdx);
        const maxCol = Math.max(activeCol, colIdx);
        selectRange(toAddress(0, minCol), toAddress(rowCount - 1, maxCol));
      } else {
        selectRange(toAddress(0, colIdx), toAddress(rowCount - 1, colIdx));
      }
      _isDragging.current = true;
    },
    [rowCount, selectRange, selection.activeCell, _isDragging],
  );

  const handleColumnMouseEnter = useCallback(
    (colIdx: number) => {
      if (_isDragging.current) {
        const activeCol = parseAddress(selection.activeCell).col;
        const minCol = Math.min(activeCol, colIdx);
        const maxCol = Math.max(activeCol, colIdx);
        selectRange(toAddress(0, minCol), toAddress(rowCount - 1, maxCol));
      }
    },
    [rowCount, selection.activeCell, selectRange, _isDragging],
  );

  const handleMouseUp = useCallback(() => {
    _isDragging.current = false;
  }, [_isDragging]);

  return (
    <div
      data-fancy-sheets-column-headers=""
      role="row"
      aria-rowindex={1}
      className="flex border-b border-[color:var(--fancy-border,var(--color-zinc-300))] bg-[color:var(--fancy-surface-muted,var(--color-zinc-100))] dark:border-[color:var(--fancy-border-dark,var(--color-zinc-600))] dark:bg-[color:var(--fancy-surface-muted-dark,var(--color-zinc-800))]"
      style={{ height: rowHeight }}
    >
      {/* Corner cell: decoration, so out of the grid's structure. */}
      <div
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center border-r border-[color:var(--fancy-border,var(--color-zinc-300))] bg-[color:var(--fancy-surface-muted,var(--color-zinc-100))] text-[11px] font-medium text-[color:var(--fancy-text-faint,var(--color-zinc-400))] dark:text-[color:var(--fancy-text-faint-dark,var(--color-zinc-400))] dark:border-[color:var(--fancy-border-dark,var(--color-zinc-600))] dark:bg-[color:var(--fancy-surface-muted-dark,var(--color-zinc-800))]"
        style={{ width: 48, minWidth: 48 }}
      />
      {/* Column letters */}
      {Array.from({ length: columnCount }, (_, i) => {
        // Only highlight if the ENTIRE column is selected (spans all rows)
        const isColSelected = selection.ranges.some((range) => {
          const s = parseAddress(range.start);
          const e = parseAddress(range.end);
          const minCol = Math.min(s.col, e.col);
          const maxCol = Math.max(s.col, e.col);
          const minRow = Math.min(s.row, e.row);
          const maxRow = Math.max(s.row, e.row);
          return i >= minCol && i <= maxCol && minRow === 0 && maxRow >= rowCount - 1;
        });
        return (
          <div
            key={i}
            role="columnheader"
            aria-colindex={i + 2}
            aria-selected={isColSelected}
            className={cn(
              "relative flex shrink-0 cursor-pointer items-center justify-center border-r border-[color:var(--fancy-border,var(--color-zinc-300))] text-[11px] font-medium select-none hover:bg-[color:var(--fancy-surface-hover,var(--color-zinc-200))] dark:border-[color:var(--fancy-border-dark,var(--color-zinc-600))] dark:hover:bg-[color:var(--fancy-surface-hover-dark,var(--color-zinc-700))]",
              isColSelected
                ? "bg-[color:var(--fancy-p-info-100,var(--color-blue-100))] text-[color:var(--fancy-p-info-700,var(--color-blue-700))] dark:bg-[color:var(--fancy-p-info-900,var(--color-blue-900))]/50 dark:text-[color:var(--fancy-p-info-300,var(--color-blue-300))]"
                : // zinc-600, not 500: 500 on the zinc-100 header is 4.39:1.
                  "text-[color:var(--fancy-text-subtle,var(--color-zinc-600))] dark:text-[color:var(--fancy-text-muted-dark,var(--color-zinc-400))] dark:hover:text-[color:var(--fancy-text-soft-dark,var(--color-zinc-300))]",
            )}
            style={{ width: getColumnWidth(i), minWidth: getColumnWidth(i) }}
            onMouseDown={(e) => handleColumnMouseDown(i, e)}
            onMouseEnter={() => handleColumnMouseEnter(i)}
            onMouseUp={handleMouseUp}
          >
            {columnToLetter(i)}
            <ColumnResizeHandle colIndex={i} />
          </div>
        );
      })}
    </div>
  );
}

ColumnHeaders.displayName = "ColumnHeaders";
