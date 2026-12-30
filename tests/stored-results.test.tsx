// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { WorkbookFileView } from "../src/components/WorkbookFileView";
import { workbookToCSV } from "../src/engine/csv";
import { recalculateWorkbook } from "../src/engine/recalc";
import { workbookFromRead } from "../src/utils/workbook-from-read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * A formula cell of a file carries the result the file stored. It is kept, so
 * code that never calculates still has it, and recalculation replaces it, so it
 * never stands in for a formula that could not be computed here.
 */

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

const readOf = (...sheets: Record<string, unknown>[]) => ({ sheets: sheets.map((cells, i) => ({ name: "ABCDE"[i], cells })) });
const f = (formula: string, computedValue?: unknown) => ({ value: null, formula, computedValue });

describe("a formula's stored result", () => {
  it.each([[3], [0], ["text"], [""], [true], [false], ["#N/A"], ["2024-05-05"]])("%j is kept", (result) => {
    expect(workbookFromRead(readOf({ A1: f("B1", result) })).sheets[0].cells.A1).toEqual({ value: null, formula: "B1", computedValue: result });
  });

  it("is left out when there is none, or when it is not a cell value", () => {
    for (const result of [undefined, null, { a: 1 }, [1]]) {
      expect(workbookFromRead(readOf({ A1: f("B1", result) })).sheets[0].cells.A1).toEqual({ value: null, formula: "B1" });
    }
    expect(workbookFromRead(readOf({ A1: { value: 1, computedValue: 2 } })).sheets[0].cells.A1).toEqual({ value: 1 });
  });

  it("is what an export without recalculation writes", () => {
    expect(workbookToCSV(workbookFromRead(readOf({ A1: f("CUBEVALUE(1)", 42) })))).toBe("42");
  });

  it("is replaced by recalculation, also by an error", () => {
    const cells = recalculateWorkbook(
      workbookFromRead(readOf({ A1: f("1+1", 99), A2: f("NOT_A_FUNCTION(1)", 99), A3: f("1+", 99), A4: f("A4", 99), A5: f("A2+1", 99) })),
    ).sheets[0].cells;
    expect(cells.A1.computedValue).toBe(2);
    expect(cells.A2.computedValue).toBe("#NAME?");
    expect(cells.A3.computedValue).toBe("#ERROR!");
    expect(cells.A4.computedValue).toBe("#CIRC!");
    // The error of the cell it reads, as in a spreadsheet application.
    expect(cells.A5.computedValue).toBe("#NAME?");
  });

  it("is not what the grid shows when the formula cannot be computed here", () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<WorkbookFileView document={readOf({ A1: f("NOT_A_FUNCTION(1)", 99), B1: f("2+2", 99) })} />));
    const shown = [...host.querySelectorAll("[data-fancy-sheets-cell]")].slice(0, 2).map((c) => c.textContent);
    expect(shown).toEqual(["#NAME?", "4"]);
  });

  it("does not leak through a chain of sheets, in either order", () => {
    const chain = [{ A1: f("B!A1", 99) }, { A1: f("C!A1", 99) }, { A1: f("D!A1", 99) }, { A1: f("E!A1", 99) }, { A1: f("1+1", 99) }];
    const values = recalculateWorkbook(workbookFromRead(readOf(...chain))).sheets.map((s) => s.cells.A1.computedValue);
    expect(values).toEqual([2, 2, 2, 2, 2]);
  });
});
