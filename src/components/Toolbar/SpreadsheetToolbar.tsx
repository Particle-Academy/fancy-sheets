import React from "react";
import { Button, Select, cn } from "@particle-academy/react-fancy";
import { useSpreadsheet } from "../Spreadsheet/Spreadsheet.context";
import { SpreadsheetFullScreenToggle } from "../Spreadsheet/SpreadsheetFullScreenToggle";
import { defaultDecimals } from "../../engine/cell-display";
import { cellEditText } from "../../engine/cell-input";
import { currencySymbol, decimalsOfCode } from "../../engine/number-format";

/** Toolbar button groups that can be toggled on/off */
export type ToolbarButton = "undo" | "bold" | "align" | "freeze" | "format" | "decimals" | "formulaBar" | "fullScreen";

const ALL_BUTTONS: ToolbarButton[] = ["undo", "bold", "align", "freeze", "format", "decimals", "formulaBar", "fullScreen"];

interface SpreadsheetToolbarProps {
  children?: React.ReactNode;
  className?: string;
  /** Additional toolbar content appended after default buttons */
  extra?: React.ReactNode;
  /** Which built-in button groups to show (default: all). Omit to show everything. */
  buttons?: ToolbarButton[];
}

/**
 * Extra classes for a toolbar button.
 *
 * The buttons are `<Button variant="ghost" size="xs">` now. react-fancy's ghost
 * styling is what this string used to spell out by hand — same padding, same
 * hover, same disabled fade — so the swap keeps a dense, size-sensitive toolbar
 * dimensionally identical while picking up the shared focus ring.
 */
const btnClass = "text-[12px]";

const activeBtnClass = "bg-[color:var(--fancy-surface-muted,var(--color-zinc-200))] dark:bg-[color:var(--fancy-surface-muted-dark,var(--color-zinc-700))]";

function DefaultToolbar({ extra, buttons }: { extra?: React.ReactNode; buttons: Set<ToolbarButton> }) {
  const {
    selection,
    activeSheet,
    editingCell,
    editValue,
    updateEdit,
    confirmEdit,
    startEdit,
    setCellFormat,
    setFrozenRows,
    setFrozenCols,
    undo,
    redo,
    canUndo,
    canRedo,
    readOnly,
  } = useSpreadsheet();

  const cell = activeSheet.cells[selection.activeCell];
  const isBold = cell?.format?.bold ?? false;
  const isItalic = cell?.format?.italic ?? false;
  const textAlign = cell?.format?.textAlign ?? "left";
  const displayFormat = cell?.format?.displayFormat ?? "auto";
  // A number format from a file that is none of the listed ones.
  const isDate = displayFormat === "date" || displayFormat === "datetime";
  const formatCode = cell?.format?.displayFormat === undefined || isDate ? cell?.format?.formatCode : undefined;
  const explicitDecimals = formatCode !== undefined && !isDate ? decimalsOfCode(formatCode) : cell?.format?.decimals;

  // Detect actual decimal places from the cell's current value
  const cellValue = cell?.computedValue ?? cell?.value;
  const inferredDecimals = (() => {
    if (explicitDecimals !== undefined) return explicitDecimals;
    // A number format with no places set shows its default, so the stepper counts from what is on screen.
    const formatDefault = defaultDecimals(displayFormat);
    if (formatDefault !== undefined) return formatDefault;
    if (typeof cellValue === "number") {
      const str = String(cellValue);
      const dotIdx = str.indexOf(".");
      return dotIdx === -1 ? 0 : str.length - dotIdx - 1;
    }
    return 0;
  })();
  const currentDecimals = explicitDecimals ?? inferredDecimals;

  const selectedAddresses = [selection.activeCell];

  const handleFormulaBarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (editingCell) {
      updateEdit(e.target.value);
    } else {
      startEdit(e.target.value);
    }
  };

  const handleFormulaBarKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      confirmEdit();
    }
  };

  const formulaBarValue = editingCell
    ? editValue
    : cellEditText(cell);

  const divider = <div className="mx-1 h-4 w-px bg-[color:var(--fancy-border,var(--color-zinc-200))] dark:bg-[color:var(--fancy-border-dark,var(--color-zinc-700))]" />;

  // Collect visible button groups, inserting dividers between them
  const groups: React.ReactNode[] = [];

  if (buttons.has("undo")) {
    groups.push(
      <React.Fragment key="undo">
        <Button aria-label="Undo (Ctrl+Z)" type="button" variant="ghost" size="xs" className={btnClass} onClick={undo} disabled={!canUndo || readOnly} title="Undo (Ctrl+Z)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" /></svg>
        </Button>
        <Button aria-label="Redo (Ctrl+Y)" type="button" variant="ghost" size="xs" className={btnClass} onClick={redo} disabled={!canRedo || readOnly} title="Redo (Ctrl+Y)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
        </Button>
      </React.Fragment>,
    );
  }

  if (buttons.has("bold")) {
    groups.push(
      <React.Fragment key="bold">
        <Button aria-label="Bold" type="button" variant="ghost" size="xs" className={cn(btnClass, isBold && activeBtnClass)} onClick={() => setCellFormat(selectedAddresses, { bold: !isBold })} disabled={readOnly} title="Bold">
          <span className="font-bold">B</span>
        </Button>
        <Button aria-label="Italic" type="button" variant="ghost" size="xs" className={cn(btnClass, isItalic && activeBtnClass)} onClick={() => setCellFormat(selectedAddresses, { italic: !isItalic })} disabled={readOnly} title="Italic">
          <span className="italic">I</span>
        </Button>
      </React.Fragment>,
    );
  }

  if (buttons.has("align")) {
    groups.push(
      <React.Fragment key="align">
        {(["left", "center", "right"] as const).map((align) => (
          <Button aria-label={`Align ${align}`} type="button" variant="ghost" size="xs" key={align} className={cn(btnClass, textAlign === align && activeBtnClass)} onClick={() => setCellFormat(selectedAddresses, { textAlign: align })} disabled={readOnly} title={`Align ${align}`}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1={align === "left" ? "3" : align === "center" ? "6" : "9"} y1="12" x2={align === "left" ? "15" : align === "center" ? "18" : "21"} y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </Button>
        ))}
      </React.Fragment>,
    );
  }

  if (buttons.has("freeze")) {
    groups.push(
      <React.Fragment key="freeze">
        <Button type="button" variant="ghost" size="xs"
          className={cn(btnClass, activeSheet.frozenRows > 0 && activeBtnClass)}
          onClick={() => {
            if (activeSheet.frozenRows > 0) { setFrozenRows(0); }
            else { const row = selection.activeCell.match(/\d+/); setFrozenRows(row ? parseInt(row[0], 10) - 1 || 1 : 1); }
          }}
          disabled={readOnly}
          aria-label={activeSheet.frozenRows > 0 ? `Unfreeze rows (${activeSheet.frozenRows} frozen)` : "Freeze rows above current cell"}
          title={activeSheet.frozenRows > 0 ? `Unfreeze rows (${activeSheet.frozenRows} frozen)` : "Freeze rows above current cell"}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="3" y1="9" x2="21" y2="9" /><line x1="3" y1="4" x2="21" y2="4" />
            <line x1="3" y1="14" x2="21" y2="14" strokeDasharray="3 3" /><line x1="3" y1="19" x2="21" y2="19" strokeDasharray="3 3" />
          </svg>
        </Button>
        <Button type="button" variant="ghost" size="xs"
          className={cn(btnClass, activeSheet.frozenCols > 0 && activeBtnClass)}
          onClick={() => {
            if (activeSheet.frozenCols > 0) { setFrozenCols(0); }
            else {
              const colMatch = selection.activeCell.match(/^([A-Z]+)/);
              if (colMatch) { const col = colMatch[1].split("").reduce((acc, ch) => acc * 26 + ch.charCodeAt(0) - 64, 0) - 1; setFrozenCols(col || 1); }
              else { setFrozenCols(1); }
            }
          }}
          disabled={readOnly}
          aria-label={activeSheet.frozenCols > 0 ? `Unfreeze columns (${activeSheet.frozenCols} frozen)` : "Freeze columns left of current cell"}
          title={activeSheet.frozenCols > 0 ? `Unfreeze columns (${activeSheet.frozenCols} frozen)` : "Freeze columns left of current cell"}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="9" y1="3" x2="9" y2="21" /><line x1="4" y1="3" x2="4" y2="21" />
            <line x1="14" y1="3" x2="14" y2="21" strokeDasharray="3 3" /><line x1="19" y1="3" x2="19" y2="21" strokeDasharray="3 3" />
          </svg>
        </Button>
      </React.Fragment>,
    );
  }

  if (buttons.has("format")) {
    groups.push(
      <React.Fragment key="format">
        {/* Was a bare <select> with a `title` and no label, so it was
            announced as an unlabelled combobox. <Select> carries the name. */}
        <Select
          aria-label="Cell format"
          size="sm"
          // <Select> is full-width by default; the bare <select> it replaced was
          // h-6 and content-sized, so without this it eats the whole toolbar.
          className="w-36 text-[11px]"
          value={formatCode !== undefined ? "custom" : displayFormat}
          onValueChange={(v) => {
            if (v !== "custom") setCellFormat(selectedAddresses, { displayFormat: v as any });
          }}
          disabled={readOnly}
          list={[
            ...(formatCode !== undefined ? [{ value: "custom", label: "Custom" }] : []),
            { value: "auto", label: "Auto" },
            { value: "text", label: "Text" },
            { value: "number", label: "Number" },
            { value: "currency", label: `Currency (${currencySymbol(cell?.format?.currency).trim()})` },
            { value: "percentage", label: "Percentage (%)" },
            { value: "date", label: "Date" },
            { value: "datetime", label: "Date & Time" },
          ]}
        />
      </React.Fragment>,
    );
  }

  if (buttons.has("decimals")) {
    groups.push(
      <React.Fragment key="decimals">
        {/* The name carries the ".0" / ".00" the button shows (WCAG 2.5.3, axe
            label-content-name-mismatch): a speech user says what they see, and
            axe compares visible text whether or not it is aria-hidden. */}
        <Button aria-label={`Decrease decimal places, .0 (currently ${currentDecimals})`} type="button" variant="ghost" size="xs" className={btnClass} onClick={() => setCellFormat(selectedAddresses, { decimals: Math.max(0, currentDecimals - 1) })} disabled={readOnly || currentDecimals <= 0} title={`Decrease decimal places (currently ${currentDecimals})`}>
          <span aria-hidden="true"><span className="text-[10px]">.0</span><span className="text-[8px]">←</span></span>
        </Button>
        <Button aria-label={`Increase decimal places, .00 (currently ${currentDecimals})`} type="button" variant="ghost" size="xs" className={btnClass} onClick={() => setCellFormat(selectedAddresses, { decimals: currentDecimals + 1 })} disabled={readOnly} title={`Increase decimal places (currently ${currentDecimals})`}>
          <span aria-hidden="true"><span className="text-[10px]">.00</span><span className="text-[8px]">→</span></span>
        </Button>
      </React.Fragment>,
    );
  }

  if (extra) {
    groups.push(<React.Fragment key="extra">{extra}</React.Fragment>);
  }

  // Full screen is about the whole workbook, not the active cell, so it sits
  // apart at the trailing edge rather than as one more formatting group. After
  // `extra` too, so a host's own actions keep their place beside the format tools.
  const showFullScreen = buttons.has("fullScreen");

  return (
    <>
      {(groups.length > 0 || showFullScreen) && (
        <div className="flex items-center gap-0.5 border-b border-[color:var(--fancy-border,var(--color-zinc-200))] px-1.5 py-1 dark:border-[color:var(--fancy-border-dark,var(--color-zinc-700))]">
          {groups.map((group, i) => (
            <React.Fragment key={i}>
              {i > 0 && divider}
              {group}
            </React.Fragment>
          ))}
          {showFullScreen && <SpreadsheetFullScreenToggle className="ml-auto shrink-0" />}
        </div>
      )}

      {buttons.has("formulaBar") && (
        <div data-fancy-sheets-formula-bar="" className="flex items-center gap-2 border-b border-[color:var(--fancy-border,var(--color-zinc-200))] px-2 py-1 dark:border-[color:var(--fancy-border-dark,var(--color-zinc-700))]">
          <span className="w-12 shrink-0 text-center text-[11px] font-medium text-[color:var(--fancy-text-muted,var(--color-zinc-500))] dark:text-[color:var(--fancy-text-muted-dark,var(--color-zinc-400))]">
            {selection.activeCell}
          </span>
          <div className="h-4 w-px bg-[color:var(--fancy-border,var(--color-zinc-200))] dark:bg-[color:var(--fancy-border-dark,var(--color-zinc-700))]" />
          <input
            aria-label={`Formula bar — ${selection.activeCell}`}
            data-fancy-sheets-formula-input=""
            className="flex-1 rounded-sm bg-transparent text-[13px] text-[color:var(--fancy-text,inherit)] dark:text-[color:var(--fancy-text-dark,var(--color-zinc-100))] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--fancy-focus,var(--color-blue-500))] dark:focus-visible:ring-[color:var(--fancy-focus-dark,var(--color-blue-400))]"
            value={formulaBarValue}
            onChange={handleFormulaBarChange}
            onKeyDown={handleFormulaBarKeyDown}
            readOnly={readOnly}
            placeholder="Enter value or formula (=SUM(A1:A5))"
          />
        </div>
      )}
    </>
  );
}

export function SpreadsheetToolbar({ children, className, extra, buttons: buttonsProp }: SpreadsheetToolbarProps) {
  const buttonsSet = new Set(buttonsProp ?? ALL_BUTTONS);
  return (
    <div data-fancy-sheets-toolbar="" className={cn("", className)}>
      {children ?? <DefaultToolbar extra={extra} buttons={buttonsSet} />}
    </div>
  );
}

SpreadsheetToolbar.displayName = "SpreadsheetToolbar";
