import { useState, useCallback, useId } from "react";
import { cn } from "@particle-academy/react-fancy";
import { useSpreadsheet } from "../Spreadsheet/Spreadsheet.context";
import { sheetNameProblem } from "../../engine/sheet-names";

interface SpreadsheetSheetTabsProps {
  className?: string;
}

export function SpreadsheetSheetTabs({ className }: SpreadsheetSheetTabsProps) {
  const { workbook, setActiveSheet, addSheet, renameSheet, deleteSheet, readOnly } = useSpreadsheet();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const handleDoubleClick = useCallback(
    (sheetId: string, name: string) => {
      if (readOnly) return;
      setRenamingId(sheetId);
      setRenameValue(name);
    },
    [readOnly],
  );

  // Said while the name is typed. Enter keeps the editor open on a name the
  // sheet cannot have; leaving the editor keeps the old name.
  const problemId = useId();
  const problem = renamingId === null ? null : sheetNameProblem(workbook.sheets, renamingId, renameValue);

  const handleRenameConfirm = useCallback(() => {
    if (renamingId && problem === null) renameSheet(renamingId, renameValue.trim());
    setRenamingId(null);
  }, [renamingId, problem, renameValue, renameSheet]);

  const activeSheet = workbook.sheets.find((s) => s.id === workbook.activeSheetId);
  const canDelete = !readOnly && workbook.sheets.length > 1 && activeSheet && renamingId !== activeSheet.id;

  // The bar holds the tablist AND the sheet controls; the tablist holds only
  // tabs. The add and delete buttons used to sit inside role="tablist", which
  // allows nothing but tabs (axe aria-required-children, critical).
  return (
    <div
      data-fancy-sheets-tabs=""
      className={cn(
        "flex items-center gap-0.5 border-t border-[color:var(--fancy-border,var(--color-zinc-200))] bg-[color:var(--fancy-surface,var(--color-zinc-50))] px-2 py-1 dark:border-[color:var(--fancy-border-dark,var(--color-zinc-700))] dark:bg-[color:var(--fancy-surface-dark,var(--color-zinc-900))]/50",
        className,
      )}
    >
      <div role="tablist" aria-label="Sheets" data-fancy-sheets-tablist="" className="flex items-center gap-0.5">
      {workbook.sheets.map((sheet) => {
        const isActive = sheet.id === workbook.activeSheetId;
        const isRenaming = renamingId === sheet.id;

        return (
          <div key={sheet.id} className="relative flex items-center">
            {isRenaming ? (
              <input
                aria-label={`Rename sheet ${sheet.name}`}
                aria-invalid={problem !== null || undefined}
                aria-describedby={problem !== null ? problemId : undefined}
                className="rounded border border-[color:var(--fancy-p-info-500,var(--color-blue-500))] bg-[color:var(--fancy-surface,var(--color-white))] text-[color:var(--fancy-text,inherit)] px-2 py-0.5 text-[12px] outline-none dark:bg-[color:var(--fancy-surface-muted-dark,var(--color-zinc-800))] dark:text-[color:var(--fancy-text-dark,var(--color-zinc-100))]"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={handleRenameConfirm}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && problem === null) handleRenameConfirm();
                  if (e.key === "Escape") {
                    // Handled: cancelling the rename is this Escape's whole
                    // job, so a full-screen workbook must not also close on it.
                    e.preventDefault();
                    setRenamingId(null);
                  }
                }}
                autoFocus
              />
            ) : (
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                data-fancy-sheet-tab={sheet.id}
                title={`${sheet.name} — double-click to rename`}
                className={cn(
                  "rounded px-3 py-1 text-[12px] font-medium transition-colors",
                  isActive
                    ? "bg-[color:var(--fancy-surface,var(--color-white))] text-[color:var(--fancy-text,var(--color-zinc-900))] shadow-sm dark:bg-[color:var(--fancy-surface-muted-dark,var(--color-zinc-800))] dark:text-[color:var(--fancy-text-dark,var(--color-zinc-100))]"
                    : "text-[color:var(--fancy-text-muted,var(--color-zinc-500))] hover:bg-[color:var(--fancy-surface-muted,var(--color-zinc-100))] hover:text-[color:var(--fancy-text-subtle,var(--color-zinc-600))] dark:text-[color:var(--fancy-text-muted-dark,var(--color-zinc-400))] dark:hover:text-[color:var(--fancy-text-muted-dark,var(--color-zinc-400))] dark:hover:bg-[color:var(--fancy-surface-muted-dark,var(--color-zinc-800))]",
                )}
                onClick={() => setActiveSheet(sheet.id)}
                onDoubleClick={() => handleDoubleClick(sheet.id, sheet.name)}
              >
                {sheet.name}
              </button>
            )}
          </div>
        );
      })}
      </div>
      {problem !== null && (
        <span
          id={problemId}
          role="alert"
          data-fancy-sheets-rename-problem=""
          className="px-2 text-[12px] text-[color:var(--fancy-p-danger-700,var(--color-red-700))] dark:text-[color:var(--fancy-p-danger-300,var(--color-red-300))]"
        >
          {problem}
        </span>
      )}
      {canDelete && (
        <button
          type="button"
          aria-label={`Delete sheet ${activeSheet.name}`}
          data-fancy-sheets-delete-sheet={activeSheet.id}
          className="ml-0.5 rounded p-0.5 text-[color:var(--fancy-text-muted,var(--color-zinc-500))] dark:text-[color:var(--fancy-text-muted-dark,var(--color-zinc-400))] hover:bg-[color:var(--fancy-surface-hover,var(--color-zinc-200))] hover:text-[color:var(--fancy-text-subtle,var(--color-zinc-600))] dark:hover:bg-[color:var(--fancy-surface-hover-dark,var(--color-zinc-700))] dark:hover:text-[color:var(--fancy-text-soft-dark,var(--color-zinc-300))]"
          onClick={() => deleteSheet(activeSheet.id)}
          title="Delete sheet"
        >
          <svg aria-hidden="true" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
        </button>
      )}
      {!readOnly && (
        <button
          type="button"
          aria-label="Add sheet"
          className="rounded px-2 py-1 text-[12px] font-medium text-[color:var(--fancy-text-muted,var(--color-zinc-500))] dark:text-[color:var(--fancy-text-muted-dark,var(--color-zinc-400))] transition-colors hover:bg-[color:var(--fancy-surface-muted,var(--color-zinc-100))] hover:text-[color:var(--fancy-text-subtle,var(--color-zinc-600))] dark:hover:bg-[color:var(--fancy-surface-muted-dark,var(--color-zinc-800))] dark:hover:text-[color:var(--fancy-text-soft-dark,var(--color-zinc-300))]"
          onClick={addSheet}
          title="Add sheet"
        >
          +
        </button>
      )}
    </div>
  );
}

SpreadsheetSheetTabs.displayName = "SpreadsheetSheetTabs";
