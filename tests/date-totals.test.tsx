// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SheetWorkbook } from "../src/components/SheetWorkbook/SheetWorkbook";
import { createEmptySheet, formatCellValue, recalculateWorkbook, type CellData, type CellFormat, type CellMap, type WorkbookData } from "../src";
import { mergeCellFormat } from "../src/engine/cell-format";
import { dateFormatOf } from "../src/engine/date-results";
import { dateKindOfCode } from "../src/engine/number-format";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * A date cell of a file holds ISO text and a date format. A spreadsheet
 * application holds a number there, so its totals count it. Ours passed it over.
 */
const D = (value: string, format: CellFormat = { displayFormat: "date" }): CellData => ({ value, format });
const DATES: CellMap = {
  A1: { value: "Due" },
  A2: D("2024-05-05"), // 45417
  A3: D("2024-05-07T12:00:00Z", { displayFormat: "datetime" }), // 45419.5
  A4: { value: "2024-05-09" }, // text that looks like a date
  A5: { value: null },
  B1: { value: 1 },
  B2: { value: 10 },
  B3: { value: 100 },
  B4: { value: 1000 },
};

function book(cells: CellMap, other: CellMap = {}): WorkbookData {
  return { sheets: [{ ...createEmptySheet("s0", "Main"), cells }, { ...createEmptySheet("s1", "Other"), cells: other }], activeSheetId: "s0" };
}
const result = (formula: string, cells: CellMap = DATES, other: CellMap = {}) =>
  recalculateWorkbook(book({ ...cells, Z1: { value: null, formula } }, other)).sheets[0].cells.Z1.computedValue;

describe("date cells in totals", () => {
  it.each([
    ["COUNT(A1:A5)", 2],
    ["SUM(A1:A5)", 45417 + 45419.5],
    ["AVERAGE(A1:A5)", (45417 + 45419.5) / 2],
    ["MIN(A1:A5)", 45417],
    ["MAX(A1:A5)", 45419.5],
    ["MEDIAN(A2:A3)", 45418.25],
    ["PRODUCT(A2,2)", 90834],
    ["MAX(A2)", 45417],
    ["MAX(A2,A3)-MIN(A2,A3)", 2.5],
    ["INT(A3)", 45419],
    ["COUNT(A4)", 0],
    ["SUM(A4)", 0],
    ["SUM(Main!A2:A3)", 45417 + 45419.5],
    ["COUNT(Main!A2)", 1],
    // An argument that is not a cell is read as the date it is, as a spreadsheet application reads it.
    ['MAX("2024-05-06",A2)', 45418],
    ["MAX(IF(B1=1,A2,A3))", 45417],
  ])("%s", (formula, expected) => {
    expect(result(formula)).toBe(expected);
  });

  it.each([
    ["SUMIF(A2:A5,A2,B2:B5)", 10],
    ['SUMIF(A2:A5,">2024-05-05",B2:B5)', 100],
    ['SUMIF(A2:A5,">"&DATE(2024,5,5),B2:B5)', 100],
    ['COUNTIF(A2:A5,"2024-05-05")', 1],
    ['COUNTIF(A2:A5,"2024-05-09")', 1],
    ['COUNTIF(A2:A5,">=2024-05-05")', 2],
    ['SUMIFS(B2:B5,A2:A5,"<=2024-05-05")', 10],
    ["SUMIF(B2:B3,10,A2:A3)", 45417],
    ['MINIFS(A2:A3,B2:B3,">0")', 45417],
    ['MAXIFS(A2:A3,B2:B3,">0")', 45419.5],
    ['AVERAGEIF(B2:B3,">0",A2:A3)', 45418.25],
  ])("%s", (formula, expected) => {
    expect(result(formula)).toBe(expected);
  });

  it("counts a date through a formula and from another sheet", () => {
    const cells: CellMap = { A1: { value: null, formula: "Other!C1" }, A2: { value: null, formula: "A1" }, A3: { value: null, formula: 'TEXT(Other!C1,"yyyy-mm-dd")' } };
    const other: CellMap = { C1: D("2024-05-05", { displayFormat: "date", formatCode: "d mmm yyyy" }) };
    expect(result("COUNT(A1:A3)", cells, other)).toBe(2);
    expect(result("MAX(A1:A3)", cells, other)).toBe(45417);
    expect(result("COUNT(Other!C1:C2)", cells, other)).toBe(1);
  });

  it("counts a cell that only a date code says is a date", () => {
    expect(result("SUM(A1)", { A1: D("2024-05-05", { formatCode: "d mmm" }) })).toBe(45417);
    expect(result("SUM(A1)", { A1: D("2024-05-05", { formatCode: '0 "d"' }) })).toBe(0);
    expect(result("SUM(A1)", { A1: D("2024-05-05", { displayFormat: "text" }) })).toBe(0);
  });

  it("follows a column of references to its first date", () => {
    const cells: CellMap = { A1: D("2024-05-05") };
    for (let r = 2; r <= 200; r++) cells[`A${r}`] = { value: null, formula: `A${r - 1}` };
    expect(result("COUNT(A1:A200)", cells)).toBe(200);
  });

  it("ends for formulas that refer to each other", () => {
    const cells: CellMap = { A1: { value: null, formula: "MAX(A2)" }, A2: { value: null, formula: "A1" } };
    expect(result("COUNT(A1:A2)", cells)).toBe("#CIRC!");
    expect(dateFormatOf(cells.A1, cells, [])).toBeNull();
  });
});

describe("a date in its own layout", () => {
  const show = (value: string | number, format: CellFormat) => formatCellValue(value, { value, format });

  it("shows through the code beside the displayFormat", () => {
    expect(show("2024-05-05", { displayFormat: "date", formatCode: "d mmm yyyy" })).toBe("5 May 2024");
    expect(show("2024-05-05T18:30:00Z", { displayFormat: "datetime", formatCode: "dd/mm/yyyy h:mm AM/PM" })).toBe("05/05/2024 6:30 PM");
    expect(show(45417, { displayFormat: "date", formatCode: "dd.mm.yyyy" })).toBe("05.05.2024");
    expect(show("2024-05-05", { formatCode: "d mmm yyyy" })).toBe("5 May 2024");
  });

  it("shows as before for a code it cannot render, and for the spreadsheet's own date", () => {
    expect(show("2024-05-05T18:00:00Z", { displayFormat: "datetime", formatCode: "[h]:mm" })).toBe("2024-05-05 18:00:00");
    expect(show("2024-05-05", { displayFormat: "date", formatCode: "0.00" })).toBe("2024-05-05");
    expect(show("2024-05-05", { displayFormat: "date", builtinFormat: 14 })).toBe("2024-05-05");
    expect(show("soon", { displayFormat: "date", formatCode: "d mmm yyyy" })).toBe("soon");
  });

  it("tells a date code from a number code", () => {
    expect(["d mmm", "yyyy", "h:mm", "mm:ss", "h AM/PM", "0.00", '0 "days"', "General", "[Red]0", "[h]:mm"].map(dateKindOfCode)).toEqual([
      "date", "date", "datetime", "datetime", "datetime", null, null, null, null, null,
    ]);
  });

  it("keeps the two together, and drops both when the cell stops being a date", () => {
    const date: CellFormat = { bold: true, displayFormat: "date", formatCode: "d mmm yyyy" };
    expect(mergeCellFormat(date, { italic: true })).toEqual({ ...date, italic: true });
    expect(mergeCellFormat(date, { formatCode: "d/m/yy h:mm" })).toEqual({ bold: true, displayFormat: "datetime", formatCode: "d/m/yy h:mm" });
    expect(mergeCellFormat(date, { formatCode: "0.0" })).toEqual({ bold: true, formatCode: "0.0" });
    expect(mergeCellFormat(date, { displayFormat: "number" })).toEqual({ bold: true, displayFormat: "number" });
    expect(mergeCellFormat({ displayFormat: "date", builtinFormat: 14 }, { displayFormat: "date" })).toEqual({ displayFormat: "date" });
    expect(mergeCellFormat({ displayFormat: "date", builtinFormat: 14 }, { formatCode: "d mmm" })).toEqual({ displayFormat: "date", formatCode: "d mmm" });
  });
});

describe("in the grid", { timeout: 30_000 }, () => {
  let root: Root | null = null;
  afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = "";
  });

  function shown(cells: CellMap, other: CellMap = {}): string[] {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<SheetWorkbook defaultData={book(cells, other)} />));
    return [...host.querySelectorAll("[data-fancy-sheets-cell]")].map((c) => c.textContent ?? "").filter((t) => t !== "");
  }

  it("shows the first and last of some dates as those dates are shown", () => {
    expect(
      shown({
        A1: { value: "Due" },
        A2: D("2024-05-05", { displayFormat: "date", formatCode: "d mmm yyyy" }),
        A3: D("2024-05-07", { displayFormat: "date", formatCode: "d mmm yyyy" }),
        B1: { value: null, formula: "MAX(A1:A3)" },
        B2: { value: null, formula: "MIN(A1:A3)" },
        B3: { value: null, formula: "MAX(B1,B2)" },
        C1: { value: null, formula: "COUNT(A1:A3)" },
        C2: { value: null, formula: "A3-A2" },
        C3: { value: null, formula: "MAX(Other!A1:A2)" },
        D1: { value: null, formula: "MAX(A1:A3)", format: { displayFormat: "number" } },
        D2: { value: null, formula: "MAX(3,4)" },
        D3: { value: null, formula: "A2" },
      }, { A2: D("2024-06-01T09:30:00Z", { displayFormat: "datetime" }) }),
    ).toEqual(["Due", "7 May 2024", "2", "45,419", "5 May 2024", "5 May 2024", "2", "4", "7 May 2024", "7 May 2024", "2024-06-01 09:30:00", "5 May 2024"]);
  });

  it("says Custom in the toolbar for a date with its own layout", () => {
    const text = shown({ A1: D("2024-05-05", { displayFormat: "date", formatCode: "d mmm yyyy" }) });
    expect(text).toEqual(["5 May 2024"]);
    expect(document.querySelector<HTMLElement>('[aria-label="Cell format"]')!.textContent).toContain("Custom");
  });
});
