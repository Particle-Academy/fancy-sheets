// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { SheetWorkbook } from "../src/components/SheetWorkbook/SheetWorkbook";
import { formatCellValue } from "../src/engine/cell-display";
import { mergeCellFormat } from "../src/engine/cell-format";
import { codeWithDecimals, decimalsOfCode, isSupportedCode } from "../src/engine/number-format";
import type { CellData, CellFormat } from "../src/types/cell";
import type { WorkbookData } from "../src/types/sheet";
import { createEmptyWorkbook } from "../src/types/sheet";
import { workbookFromRead } from "../src/utils/workbook-from-read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * A number format from a file that no `displayFormat` describes. The grid knew no
 * such field, and an amount in a currency holy-sheet could not name was shown as
 * US dollars.
 */
const shown = (value: number, formatCode: string) => formatCellValue(value, { value, format: { formatCode } });

afterEach(() => {
  document.body.innerHTML = "";
});

function mount(el: ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(el));
  return host;
}

function workbookWith(a1: CellData): WorkbookData {
  const wb = createEmptyWorkbook();
  wb.sheets[0].cells = { A1: a1 };
  return wb;
}

// Each test mounts a whole workbook, which takes seconds on a busy machine.
describe("a cell shown by a formatCode", () => {
  it.each([
    ["[$NZD] #,##0.00", "NZD 1,234.50", "-NZD 1,234.50"],
    ["[$NZ$-1409]#,##0.00", "NZ$1,234.50", "-NZ$1,234.50"],
    ["#,##0.00 [$€-407]", "1,234.50 €", "-1,234.50 €"],
    ['#,##0.00 "kr"', "1,234.50 kr", "-1,234.50 kr"],
    ["[$$]#,##0", "$1,235", "-$1,235"],
    ['"Qty "0', "Qty 1235", "-Qty 1235"],
    ['0.000 "kg"', "1234.500 kg", "-1234.500 kg"],
  ])("%s", (code, positive, negative) => {
    expect(shown(1234.5, code)).toBe(positive);
    expect(shown(-1234.5, code)).toBe(negative);
  });

  it.each(["# ?/?", "[h]:mm", "[mm]:ss", "[<100]0.0;0", "", "0".repeat(300)])("shows the plain value for %j, which it cannot render", (code) => {
    expect(isSupportedCode(code)).toBe(false);
    expect(shown(1234.5, code)).toBe("1234.5");
  });

  it("gives way to a displayFormat, as in the written file", () => {
    expect(formatCellValue(0.5, { value: 0.5, format: { displayFormat: "percentage", formatCode: "0.000" } })).toBe("50.0%");
  });

  it("shows a date formula through its code", () => {
    expect(formatCellValue(45000, { value: null, formula: "TODAY()", format: { formatCode: '0 "days"' } })).toBe("45000 days");
  });

  it("checks a hostile code in linear time", () => {
    const start = performance.now();
    for (const unit of ["[", '"', "\\", "[$", "0.", "#"]) {
      isSupportedCode(unit.repeat(200_000));
      codeWithDecimals(unit.repeat(200_000), 3);
      shown(1, unit.repeat(200_000));
    }
    expect(performance.now() - start).toBeLessThan(3000);
  });
});

describe("changing the format of such a cell", { timeout: 30_000 }, () => {
  it("counts and changes the decimals inside the code", () => {
    expect(decimalsOfCode('"No. 0.000 "#,##0.00 "kr"')).toBe(2);
    expect(codeWithDecimals('#,##0.00 "kr";-#,##0.00 "kr"', 3)).toBe('#,##0.000 "kr";-#,##0.000 "kr"');
    expect(codeWithDecimals("[$€-407]#,##0.0", 0)).toBe("[$€-407]#,##0");
    expect(codeWithDecimals("[$€-407]#,##0", 1)).toBe("[$€-407]#,##0.0");
    expect(codeWithDecimals('"text"', 1)).toBe('"text"');
  });

  it("keeps one of displayFormat and formatCode", () => {
    const kr: CellFormat = { bold: true, formatCode: '#,##0.00 "kr"' };
    expect(mergeCellFormat(kr, { decimals: 1 })).toEqual({ bold: true, formatCode: '#,##0.0 "kr"' });
    expect(mergeCellFormat(kr, { italic: true })).toEqual({ ...kr, italic: true });
    expect(mergeCellFormat(kr, { displayFormat: "number" })).toEqual({ bold: true, displayFormat: "number" });
    expect(mergeCellFormat({ displayFormat: "number" }, { formatCode: "0.0" })).toEqual({ formatCode: "0.0" });
  });

  it("says Custom in the toolbar, and offers the cell's own currency", () => {
    const host = mount(<SheetWorkbook defaultData={workbookWith({ value: 1234.5, format: { formatCode: "[$NZ$-1409]#,##0.00", currency: "NZD" } })} />);
    const toolbar = host.querySelector("[data-fancy-sheets-toolbar]")!;
    expect(host.textContent).toContain("NZ$1,234.50");
    expect(toolbar.textContent).toContain("Custom");
    expect(toolbar.querySelector('button[aria-label^="Decrease decimal places"]')!.getAttribute("aria-label")).toContain("(currently 2)");
    act(() => (toolbar.querySelector('button[aria-label^="Increase decimal places"]') as HTMLButtonElement).click());
    expect(host.textContent).toContain("NZ$1,234.500");
  });
});

describe("a read currency nobody named", () => {
  it("is a number, never dollars", () => {
    const read = { sheets: [{ name: "S", cells: { A1: { value: 1235, format: { displayFormat: "currency", decimals: 0, bold: true } }, A2: { value: 5, format: { displayFormat: "currency" } } } }] };
    const { cells } = workbookFromRead(read).sheets[0];
    expect(cells.A1.format).toEqual({ displayFormat: "number", decimals: 0, bold: true });
    expect(formatCellValue(cells.A1.value, cells.A1)).toBe("1,235");
    expect(formatCellValue(cells.A2.value, cells.A2)).toBe("5.00");
  });

  it("keeps a formatCode and a named currency", () => {
    const read = { sheets: [{ name: "S", cells: { A1: { value: 1, format: { formatCode: '0 "kr"' } }, A2: { value: 1235, format: { displayFormat: "currency", decimals: 0, currency: "NZD" } } } }] };
    const { cells } = workbookFromRead(read).sheets[0];
    expect(formatCellValue(cells.A1.value, cells.A1)).toBe("1 kr");
    expect(formatCellValue(cells.A2.value, cells.A2)).toBe("NZD 1,235");
  });
});
