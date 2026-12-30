// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Spreadsheet, createEmptySheet, lexFormula, recalculateWorkbook, useSpreadsheet, type SpreadsheetContextValue, type WorkbookData } from "../src";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * A formula names a sheet by its name. A sheet that is renamed takes its formulas
 * along, and one that is removed leaves `#REF!`: never a 0, which looks real.
 */

let root: Root | undefined;
let sheets: SpreadsheetContextValue;

beforeEach(() => {
  root = undefined;
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

/** "One" with the formulas in column A, and a sheet of numbers: A1 5, A2 7. */
function book(name: string, formulas: string[], others: string[] = []): WorkbookData {
  const one = createEmptySheet("one", "One");
  formulas.forEach((formula, i) => (one.cells[`A${i + 1}`] = { value: null, formula }));
  const numbers = (id: string, called: string, a1: number) => ({ ...createEmptySheet(id, called), cells: { A1: { value: a1 }, A2: { value: 7 } } });
  return { sheets: [one, numbers("two", name, 5), ...others.map((o, i) => numbers(`other${i}`, o, 100))], activeSheetId: "one" };
}

const results = (w: WorkbookData, sheet = 0) => Object.values(w.sheets[sheet].cells).map((c) => c.computedValue);
const formulasOf = (w: WorkbookData, sheet = 0) => Object.values(w.sheets[sheet].cells).map((c) => c.formula);
const calc = (name: string, ...formulas: string[]) => results(recalculateWorkbook(book(name, formulas)));

function open(data: WorkbookData) {
  function Grab() {
    sheets = useSpreadsheet();
    return null;
  }
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<Spreadsheet defaultData={data}><Grab /></Spreadsheet>));
}

function renamed(data: WorkbookData, id: string, name: string): WorkbookData {
  open(data);
  act(() => sheets.renameSheet(id, name));
  return sheets.workbook;
}

describe("a sheet name in a formula", () => {
  it.each([
    ["Two", "'Two'!A1*2", 10],
    ["Two B", "'Two B'!A1*2", 10],
    ["Two B", "SUM('Two B'!A1:A3)", 12],
    ["Two B", "Two B!A1*2", 10],
    ["O'Brien", "'O''Brien'!A1*2", 10],
    ["O'Brien", "SUM('O''Brien'!A1:A2)", 12],
    ["Q3 (net), 50%", "'Q3 (net), 50%'!A1", 5],
    ["a!b:c", "'a!b:c'!A1", 5],
    ["Zwölf", "Zwölf!A1", 5],
    ["売上", "SUM(売上!A1:A2)", 12],
    ["2024", "2024!A1", 5],
    ["Two", "two!A1+'TWO'!A2", 12],
    ["Two", "Two!$A$1*2", 10],
    ["Two", "SUM('Two'!$A$1:$A$2)", 12],
    ["Two", "SUM(Two!A1:Two!A2)", 12],
    ["Two", "IF(TRUE, Two!A2) + 1", 8],
  ])("of %j is read in =%s", (name, formula, expected) => {
    expect(calc(name, formula)).toEqual([expected]);
  });

  it("is not looked for in text, where a double quote is written twice", () => {
    expect(calc("Two", '"Two!A1"', "\"it's \"&Two!A1", 'Two!A1&" ""x"" y"')).toEqual(["Two!A1", "it's 5", '5 "x" y']);
  });

  it("reads $A$1 on its own sheet", () => {
    const w = book("Two", ["$C$1*2", "SUM($C$1:C$2)"]);
    w.sheets[0].cells.C1 = { value: 3 };
    w.sheets[0].cells.C2 = { value: 4 };
    expect(results(recalculateWorkbook(w)).slice(0, 2)).toEqual([6, 7]);
  });
});

describe("a reference to a sheet that is not there", () => {
  it("is #REF! in every total and calculation, never 0", () => {
    const formulas = [
      "Two!A1", "Two!A1*2", "-Two!A1", "SUM(Two!A1:A2)", "SUM(Two!A1)", "SUM(1,Two!A1:A2)", "AVERAGE(Two!A1:A2)", "COUNT(Two!A1:A2)",
      'COUNTIF(Two!A1:A2,">1")', "SUM(Two!A1:A2)+1", "LEN(Two!A1)", 'Two!A1&"x"', "#REF!A1*2", "SUM(#REF!A1:B2)", "SUM(#REF!A1:#REF!B2)", "A1+1",
    ];
    expect(calc("Gone", ...formulas)).toEqual(formulas.map(() => "#REF!"));
  });

  it("can be caught, and does not count where it is not used", () => {
    expect(calc("Gone", "IFERROR(SUM(Two!A1:A2),9)", "ISERROR(Two!A1)", "IF(FALSE,Two!A1,4)")).toEqual([9, true, 4]);
  });
});

describe("renaming a sheet", () => {
  it("changes every formula that names it, and what it returns stays", () => {
    const w = renamed(book("Two", ["Two!A1*2", "SUM(Two!A1:A2)", "two!A1 + 'TWO'!A2", "SUM(Two!A1:Two!A2)", "Two!$A$1"]), "two", "New");
    expect(formulasOf(w)).toEqual(["New!A1*2", "SUM(New!A1:A2)", "New!A1 + 'New'!A2", "SUM(New!A1:New!A2)", "New!$A$1"]);
    expect(results(w)).toEqual([10, 12, 12, 12, 5]);
    expect(w.sheets.map((s) => s.name)).toEqual(["One", "New"]);
  });

  it("on the sheet itself and on every other sheet", () => {
    const data = book("Two", ["Two!A1"], ["Three"]);
    data.sheets[1].cells.B1 = { value: null, formula: "Two!A2" };
    data.sheets[2].cells.B1 = { value: null, formula: "Two!A2+One!A1" };
    const w = renamed(data, "two", "New");
    expect(w.sheets.map((s) => Object.values(s.cells).map((c) => c.formula).filter(Boolean))).toEqual([["New!A1"], ["New!A2"], ["New!A2+One!A1"]]);
    expect(w.sheets[2].cells.B1.computedValue).toBe(12);
  });

  it.each([
    ["New name", "'New name'!A1"],
    ["O'Brien", "'O''Brien'!A1"],
    ["Q1", "'Q1'!A1"],
    ["R1C1", "'R1C1'!A1"],
    ["2024", "'2024'!A1"],
    ["a-b", "'a-b'!A1"],
    ["a!b", "'a!b'!A1"],
    ["TRUE", "'TRUE'!A1"],
    ["$& $1", "'$& $1'!A1"],
    ["Umsätze", "Umsätze!A1"],
  ])("to %j writes =%s", (name, formula) => {
    const w = renamed(book("Two", ["Two!A1"]), "two", name);
    expect(formulasOf(w)).toEqual([formula]);
    expect(results(w)).toEqual([5]);
  });

  it("from a name that needs quotes", () => {
    const w = renamed(book("O'Brien & Co", ["SUM('O''Brien & Co'!A1:A2)", "'o''brien & co'!A1"]), "two", "New");
    expect(formulasOf(w)).toEqual(["SUM('New'!A1:A2)", "'New'!A1"]);
    expect(results(w)).toEqual([12, 5]);
  });

  it("leaves text and longer names alone", () => {
    const formulas = ['"Two!A1"', '"say ""Two!A1"" "&Two!A1', "Two2!A1", "MyTwo!A1", "'My Two'!A1", "'Two 2'!A1", "'It''s Two'!A1"];
    const w = renamed(book("Two", formulas, ["Two2", "MyTwo", "My Two", "Two 2", "It's Two"]), "two", "New");
    expect(formulasOf(w)).toEqual(['"Two!A1"', '"say ""Two!A1"" "&New!A1', ...formulas.slice(2)]);
    expect(results(w)).toEqual(["Two!A1", 'say "Two!A1" 5', 100, 100, 100, 100, 100]);
  });

  it("is one undo step, and one redo", () => {
    open(book("Two", ["Two!A1*2", "SUM(Two!A1:A2)"]));
    act(() => sheets.renameSheet("two", "New"));
    act(() => sheets.undo());
    expect(sheets.workbook.sheets[1].name).toBe("Two");
    expect(formulasOf(sheets.workbook)).toEqual(["Two!A1*2", "SUM(Two!A1:A2)"]);
    expect(results(sheets.workbook)).toEqual([10, 12]);
    expect(sheets.canUndo).toBe(false);
    act(() => sheets.redo());
    expect(sheets.workbook.sheets[1].name).toBe("New");
    expect(results(sheets.workbook)).toEqual([10, 12]);
  });

  it("takes along a formula that is still being typed", () => {
    open(book("Two", ["1"]));
    act(() => sheets.startEdit("=Two!A2"));
    act(() => sheets.renameSheet("two", "New"));
    expect(formulasOf(sheets.workbook)).toEqual(["New!A2"]);
    expect(results(sheets.workbook)).toEqual([7]);
  });
});

/** What holy-sheet's read() returns beside the cells, kept by a host on the workbook. */
function withMore(): WorkbookData {
  const data = book("Two", ["1"]);
  Object.assign(data, { definedNames: [{ name: "Rates", ref: "Two!$A$1:$A$2" }, { name: "Two", ref: "One!$A$1" }] });
  Object.assign(data.sheets[0], {
    charts: [{ type: "column", title: "Two!", categories: "'Two'!A1:A2", series: [{ name: "Two", values: "'Two'!B1:B2" }, { values: "'Two2'!B1:B2" }] }],
    dataValidations: [{ range: "B1", type: "list", source: "'Two'!A1:A10" }, { range: "B2", type: "list", values: ["Two", "Two!A1 or so"] }],
    print: { area: "Two!A1:B5,Two!D1:E5", titles: "Two!$1:$2" },
    conditionalFormats: [{ range: "A1", formula: 'Two!A1>"Two!A1"' }],
  });
  return data;
}
const more = (w: WorkbookData) => ({ ...(w as object), sheets: undefined, activeSheetId: undefined, ...(w.sheets[0] as object), cells: undefined }) as Record<string, any>;

describe("what a host keeps on the workbook", () => {
  it("follows a renamed sheet where it is a reference, and stays where it is text", () => {
    const m = more(renamed(withMore(), "two", "New"));
    expect(m.charts).toEqual([
      { type: "column", title: "Two!", categories: "'New'!A1:A2", series: [{ name: "Two", values: "'New'!B1:B2" }, { values: "'Two2'!B1:B2" }] },
    ]);
    expect(m.dataValidations).toEqual([{ range: "B1", type: "list", source: "'New'!A1:A10" }, { range: "B2", type: "list", values: ["Two", "Two!A1 or so"] }]);
    expect(m.definedNames).toEqual([{ name: "Rates", ref: "New!$A$1:$A$2" }, { name: "Two", ref: "One!$A$1" }]);
    expect(m.print).toEqual({ area: "New!A1:B5,New!D1:E5", titles: "New!$1:$2" });
    expect(m.conditionalFormats).toEqual([{ range: "A1", formula: 'New!A1>"Two!A1"' }]);
  });

  it("is still there after a sheet is added or removed", () => {
    open(withMore());
    act(() => sheets.addSheet());
    expect(more(sheets.workbook).definedNames).toHaveLength(2);
    act(() => sheets.deleteSheet("two"));
    const m = more(sheets.workbook);
    expect(m.definedNames[0].ref).toBe("#REF!$A$1:$A$2");
    expect(m.charts[0].categories).toBe("#REF!A1:A2");
    expect(m.charts[0].series[1].values).toBe("'Two2'!B1:B2");
  });
});

describe("removing a sheet", () => {
  it("turns the references to it into #REF!, also when a sheet gets that name again", () => {
    open(book("Sheet 1", ["'Sheet 1'!A1*2", "SUM('Sheet 1'!A1:A2)", "SUM(Other!A1:A2)", '"Sheet 1!A1"'], ["Other"]));
    act(() => sheets.deleteSheet("two"));
    expect(formulasOf(sheets.workbook)).toEqual(["#REF!A1*2", "SUM(#REF!A1:A2)", "SUM(Other!A1:A2)", '"Sheet 1!A1"']);
    expect(results(sheets.workbook)).toEqual(["#REF!", "#REF!", 107, "Sheet 1!A1"]);

    act(() => sheets.addSheet());
    expect(sheets.workbook.sheets.map((s) => s.name)).toEqual(["One", "Other", "Sheet 1"]);
    act(() => sheets.setActiveSheet("one"));
    act(() => sheets.setCellValue("C1", "1"));
    expect(results(sheets.workbook).slice(0, 3)).toEqual(["#REF!", "#REF!", 107]);
  });

  it("is one undo step, and so is adding one", () => {
    open(book("Two", ["SUM(Two!A1:A2)"]));
    act(() => sheets.deleteSheet("two"));
    act(() => sheets.undo());
    expect(formulasOf(sheets.workbook)).toEqual(["SUM(Two!A1:A2)"]);
    expect(results(sheets.workbook)).toEqual([12]);
    act(() => sheets.addSheet());
    act(() => sheets.undo());
    expect(sheets.workbook.sheets.map((s) => s.name)).toEqual(["One", "Two"]);
    expect(sheets.canUndo).toBe(false);
  });

  it("of three, and adding one, gives four different names over time", () => {
    const names = ["Sheet 1", "Sheet 2", "Sheet 3"];
    open({ sheets: names.map((n, i) => createEmptySheet(`s${i}`, n)), activeSheetId: "s0" });
    act(() => sheets.deleteSheet("s1"));
    act(() => sheets.addSheet());
    expect(sheets.workbook.sheets.map((s) => s.name)).toEqual(["Sheet 1", "Sheet 3", "Sheet 2"]);
    act(() => sheets.addSheet());
    expect(sheets.workbook.sheets.map((s) => s.name)).toEqual(["Sheet 1", "Sheet 3", "Sheet 2", "Sheet 4"]);
  });
});

describe("a long formula from a file", () => {
  it.each(["'", "''", "'a", "a ", "a:", "[", "[a]", "#", "#REF!", "$", "$A", '"', '"a', "Two!", "'Two'!A1+", "a!b", "A1:", "é"])("made of %j is read in linear time", (unit) => {
    const formula = unit.repeat(100_000);
    const start = performance.now();
    lexFormula(formula);
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it("is renamed in linear time", () => {
    const data = book("Two", [Array(20_000).fill("Two!A1").join("+") + "+'".repeat(50_000)]);
    open(data);
    const start = performance.now();
    act(() => sheets.renameSheet("two", "New"));
    expect(performance.now() - start).toBeLessThan(4000);
    expect(formulasOf(sheets.workbook)[0]).not.toContain("Two");
  });
});
