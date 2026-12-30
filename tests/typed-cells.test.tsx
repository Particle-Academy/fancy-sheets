// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SheetWorkbook } from "../src/components/SheetWorkbook/SheetWorkbook";
import type { CellData } from "../src/types/cell";
import type { WorkbookData } from "../src/types/sheet";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Opening a cell and leaving it unchanged must never change it, whichever way
 * the edit ends. Every commit used to go through "does Number() accept it", so a
 * text cell "007" that was only looked at became 7.
 */

let roots: Root[] = [];

afterEach(() => {
  for (const r of roots) act(() => r.unmount());
  roots = [];
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

interface Sheet {
  host: HTMLElement;
  cell: (address: string) => CellData | undefined;
  changes: () => number;
}

function open(cells: Record<string, CellData>): Sheet {
  const data: WorkbookData = {
    activeSheetId: "s",
    sheets: [
      { id: "s", name: "S", cells, columnWidths: {}, mergedRegions: [], columnFilters: {}, frozenRows: 0, frozenCols: 0 },
      { id: "t", name: "T", cells: {}, columnWidths: {}, mergedRegions: [], columnFilters: {}, frozenRows: 0, frozenCols: 0 },
    ],
  };
  let last = data;
  let changes = 0;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  act(() =>
    root.render(
      <SheetWorkbook
        defaultData={data}
        rowCount={5}
        columnCount={4}
        onChange={(d) => {
          changes++;
          last = d;
        }}
      />,
    ),
  );
  return { host, cell: (a) => last.sheets[0].cells[a], changes: () => changes };
}

function key(target: EventTarget, k: string, init: KeyboardEventInit = {}) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }));
  });
}

function type(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const grid = (s: Sheet) => s.host.querySelector<HTMLElement>("[data-fancy-sheets-grid]")!;
const editor = (s: Sheet) => s.host.querySelector<HTMLInputElement>("[data-fancy-sheets-cell-editor]")!;
const bar = (s: Sheet) => s.host.querySelector<HTMLInputElement>("[data-fancy-sheets-formula-input]")!;
const cellAt = (s: Sheet, index: number) => s.host.querySelectorAll<HTMLElement>("[data-fancy-sheets-cell]")[index]!;
const undo = (s: Sheet) => s.host.querySelector<HTMLButtonElement>('[aria-label^="Undo"]')!;

const mouse = (el: HTMLElement, name: string) =>
  act(() => {
    el.dispatchEvent(new MouseEvent(name, { bubbles: true, button: 0 }));
  });

/** Every way an open edit ends with what is in the editor. */
const COMMITS: Record<string, (s: Sheet) => void> = {
  Enter: (s) => key(editor(s), "Enter"),
  Tab: (s) => key(editor(s), "Tab"),
  blur: (s) => {
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 1000);
    act(() => editor(s).blur());
  },
  "a click on another cell": (s) => mouse(cellAt(s, 6), "mousedown"),
  "another sheet's tab": (s) => {
    const tab = [...s.host.querySelectorAll<HTMLElement>("button, [role=tab]")].find((b) => b.textContent === "T")!;
    act(() => tab.click());
  },
  "Enter in the formula bar": (s) => key(bar(s), "Enter"),
};

const KEPT: Record<string, CellData> = {
  "leading zeros": { value: "007" },
  "text that is a number": { value: "12" },
  "text TRUE": { value: "TRUE" },
  "text 1e5": { value: "1e5" },
  "a 20-digit id": { value: "12345678901234567890" },
  "spaces around a number": { value: " 12 " },
  "0x10": { value: "0x10" },
  Infinity: { value: "Infinity" },
  "a phone number": { value: "+15550100" },
  "an amount as text": { value: "1.50" },
  "text that is a formula": { value: "=A1" },
  "a phone number with spaces": { value: "0555 0100" },
  "a date as text": { value: "2026-01-15" },
  "a date": { value: "2026-01-15", format: { displayFormat: "date" } },
  "a date with a time": { value: "2026-01-15T18:00:00Z", format: { displayFormat: "date" } },
  "text that begins with =": { value: "=not a formula" },
  "a number": { value: 1234.5, format: { displayFormat: "currency", currency: "NZD" } },
  "a very large number": { value: 1e21 },
  "a very small number": { value: 1e-7 },
  true: { value: true },
  false: { value: false, format: { bold: true } },
  "a formula": { value: null, formula: "1+1", computedValue: 2 },
  "text in a text cell": { value: "0012", format: { displayFormat: "text" } },
  "a number in a text cell": { value: 12, format: { displayFormat: "text" } },
  "an empty cell with a format": { value: null, format: { bold: true } },
  "a comment and meta": { value: "007", comment: { text: "id" }, meta: { a: 1 } },
};

describe("a cell opened and left unchanged stays what it was", () => {
  for (const [how, commit] of Object.entries(COMMITS)) {
    it.each(Object.entries(KEPT))(`${how}: %s`, (_what, cell) => {
      const s = open({ A1: cell });
      key(grid(s), "Enter");
      expect(editor(s)).not.toBeNull();
      commit(s);
      expect(editor(s)).toBeNull();
      expect(s.cell("A1")).toEqual(cell);
      expect(s.changes(), "nothing to report to the host").toBe(0);
      expect(undo(s).disabled, "nothing to undo").toBe(true);
    });
  }

  it("does not create a cell where there was none", () => {
    const s = open({});
    key(grid(s), "Enter");
    key(editor(s), "Enter");
    expect(s.cell("A1")).toBeUndefined();
  });

  it("stays unchanged when the text is changed and changed back", () => {
    const s = open({ A1: { value: "007" } });
    key(grid(s), "Enter");
    type(editor(s), "0078");
    type(editor(s), "007");
    key(editor(s), "Enter");
    expect(s.cell("A1")).toEqual({ value: "007" });
  });

  it("does not undo a change someone else made while the cell was open", () => {
    const book = (value: string): WorkbookData => ({
      activeSheetId: "s",
      sheets: [{ id: "s", name: "S", cells: { A1: { value } }, columnWidths: {}, mergedRegions: [], columnFilters: {}, frozenRows: 0, frozenCols: 0 }],
    });
    let last: WorkbookData | undefined;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    roots.push(root);
    const render = (value: string) =>
      act(() => root.render(<SheetWorkbook data={book(value)} rowCount={3} columnCount={2} onChange={(d) => (last = d)} />));
    render("007");
    key(host.querySelector("[data-fancy-sheets-grid]")!, "Enter");
    render("008");
    last = undefined;
    key(host.querySelector("[data-fancy-sheets-cell-editor]")!, "Enter");
    expect(last).toBeUndefined();
    expect(host.querySelector("[data-fancy-sheets-cell]")!.textContent).toBe("008");
  });

  it("keeps what undo and redo bring back", () => {
    const s = open({ A1: { value: "007" } });
    key(grid(s), "Enter");
    type(editor(s), "x");
    key(editor(s), "Enter");
    act(() => undo(s).click());
    expect(s.cell("A1")).toEqual({ value: "007" });
    key(grid(s), "ArrowUp");
    key(grid(s), "Enter");
    key(editor(s), "Enter");
    expect(s.cell("A1")).toEqual({ value: "007" });
  });
});

/** Types into A1 from the grid, the way a person does. */
function typed(text: string, cell?: CellData): CellData | undefined {
  const s = open(cell ? { A1: cell } : {});
  key(grid(s), text[0]!);
  type(editor(s), text);
  key(editor(s), "Enter");
  return s.cell("A1");
}

describe("what typing gives", () => {
  it.each([
    ["12", 12],
    ["-3.5", -3.5],
    [".5", 0.5],
    ["5.", 5],
    ["0", 0],
    ["0.10", 0.1],
    [" 12 ", 12],
    ["1e5", 100000],
    ["123456789012345", 123456789012345],
    ["3.14159265358979323846", Math.PI],
    ["TRUE", true],
    ["false", false],
  ])("%j is a value", (text, value) => {
    expect(typed(text)?.value).toBe(value);
  });

  it.each([
    "007", "-007", "00.5", "1234567890123456", "12345678901234567890", "+15550100", "0555 0100", "555-0100",
    "0x10", "0b11", "Infinity", "-Infinity", "NaN", "1e999", "1,234", "12 rooms", "2026-01-15", "  text ", "=", "tru",
  ])("%j stays text", (text) => {
    expect(typed(text)).toEqual({ value: text });
  });

  it("=1+1 is a formula", () => {
    expect(typed("=1+1")).toMatchObject({ formula: "1+1", computedValue: 2 });
  });

  it.each(["12", "TRUE", "1e5", " 12 ", "=1+1", "=B1"])("%j stays text in a cell formatted as text", (text) => {
    const format = { displayFormat: "text" } as const;
    expect(typed(text, { value: null, format })).toEqual({ value: text, format });
    expect(typed(text, { value: "x", format })).toEqual({ value: text, format });
  });

  it("a cell that held a number as text goes on holding text", () => {
    expect(typed("0078", { value: "007" })).toEqual({ value: "0078" });
    expect(typed("8", { value: "007" })).toEqual({ value: "8" });
    expect(typed("124", { value: "123" })).toEqual({ value: "124" });
  });

  it("a cell that held a formula as text goes on holding text, until it is cleared", () => {
    expect(typed("=A12", { value: "=A1" })).toEqual({ value: "=A12" });
    expect(typed("=1+1", { value: "" })).toMatchObject({ formula: "1+1", computedValue: 2 });
    expect(typed("=2+2", { value: "=1+1", formula: "1+1", computedValue: 2 })).toMatchObject({ formula: "2+2", computedValue: 4 });
  });

  it("a cell that held a word takes a number", () => {
    expect(typed("12", { value: "n/a" })).toEqual({ value: 12 });
    expect(typed("12", { value: "" })).toEqual({ value: 12 });
  });

  it("keeps the format, comment and meta of the cell", () => {
    const rest = { format: { bold: true }, comment: { text: "c" }, meta: { a: 1 } };
    expect(typed("12", { value: 5, ...rest })).toEqual({ value: 12, ...rest });
  });

  it.each(Object.entries(COMMITS))("is kept on %s", (how, commit) => {
    const s = open({ A1: { value: "old" } });
    key(grid(s), "n");
    type(editor(s), "new");
    commit(s);
    expect(s.cell("A1"), how).toEqual({ value: "new" });
  });

  it("is dropped on Escape", () => {
    const s = open({ A1: { value: "old" } });
    key(grid(s), "n");
    key(editor(s), "Escape");
    expect(s.cell("A1")).toEqual({ value: "old" });
  });

  it("selects the cell that was clicked", () => {
    const s = open({});
    key(grid(s), "n");
    mouse(cellAt(s, 6), "mousedown");
    expect(cellAt(s, 6).dataset.active).toBe("true");
  });

  it("reads a long hostile text quickly", () => {
    const start = performance.now();
    for (const text of ["1".repeat(200_000) + "x", "1".repeat(200_000), " ".repeat(200_000) + "x", ".".repeat(200_000)]) typed(text);
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
