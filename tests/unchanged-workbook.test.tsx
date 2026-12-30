// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, StrictMode, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SheetWorkbook } from "../src/components/SheetWorkbook/SheetWorkbook";
import { useSpreadsheet } from "../src/components/Spreadsheet/Spreadsheet.context";
import { csvToWorkbook, workbookToCSV } from "../src/engine/csv";
import type { CellData } from "../src/types/cell";
import type { WorkbookData } from "../src/types/sheet";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement;
let clipboard = "";

beforeEach(() => {
  clipboard = "";
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      // Windows stores its own line ends.
      writeText: async (text: string) => void (clipboard = text.replace(/\n/g, "\r\n")),
      readText: async () => clipboard,
    },
  });
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

const sheet = (id: string, cells: Record<string, CellData>) => ({
  id, name: id.toUpperCase(), cells, columnWidths: {}, mergedRegions: [], columnFilters: {}, frozenRows: 0, frozenCols: 0,
});
const book = (cells: Record<string, CellData> = {}): WorkbookData => ({ activeSheetId: "s", sheets: [sheet("s", cells), sheet("t", { A1: { value: "second" } })] });

function mount(el: ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(el));
}

const grid = () => host.querySelector<HTMLElement>("[data-fancy-sheets-grid]")!;
const editor = () => host.querySelector<HTMLInputElement>("[data-fancy-sheets-cell-editor]")!;
const shown = (i: number) => host.querySelectorAll<HTMLElement>("[data-fancy-sheets-cell]")[i]!.textContent;
const undo = () => host.querySelector<HTMLButtonElement>('[aria-label^="Undo"]')!;
const tab = (name: string) => [...host.querySelectorAll<HTMLElement>("[role=tab]")].find((b) => b.textContent === name)!;
const press = async (target: EventTarget, key: string, init: KeyboardEventInit = {}) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
  });
const copy = () => press(grid(), "c", { ctrlKey: true });
const paste = () => press(grid(), "v", { ctrlKey: true });

const FORMULAS: Record<string, CellData> = {
  A1: { value: "007" },
  B1: { value: null, formula: "1+1", computedValue: 99 },
  C1: { value: null, formula: "T!A1" },
};

describe("onChange is for edits", () => {
  it.each([
    ["uncontrolled", (onChange: () => void) => <SheetWorkbook defaultData={book(FORMULAS)} onChange={onChange} rowCount={3} columnCount={3} />],
    ["controlled", (onChange: () => void) => <SheetWorkbook data={book(FORMULAS)} onChange={onChange} rowCount={3} columnCount={3} />],
    ["in StrictMode", (onChange: () => void) => <StrictMode><SheetWorkbook data={book(FORMULAS)} onChange={onChange} rowCount={3} columnCount={3} /></StrictMode>],
    ["with no data", (onChange: () => void) => <SheetWorkbook onChange={onChange} rowCount={3} columnCount={3} />],
  ])("opening a workbook and moving around does not call it, %s", async (_, el) => {
    const onChange = vi.fn();
    mount(el(onChange));
    for (const key of ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"]) await press(grid(), key);
    await press(grid(), "ArrowRight", { shiftKey: true });
    await copy();
    const second = host.querySelectorAll<HTMLElement>("[role=tab]")[1];
    if (second) act(() => second.click());
    act(() => host.querySelectorAll<HTMLElement>("[role=tab]")[0]!.click());
    await press(grid(), "Enter");
    await press(editor(), "Enter");
    expect(onChange).not.toHaveBeenCalled();
    expect(undo().disabled).toBe(true);
  });

  it("shows the formulas it calculated, and reports them with the first edit", async () => {
    const onChange = vi.fn();
    mount(<SheetWorkbook data={book(FORMULAS)} onChange={onChange} rowCount={3} columnCount={3} />);
    expect([shown(1), shown(2)]).toEqual(["2", "second"]);
    await press(grid(), "ArrowDown");
    await press(grid(), "x");
    await press(editor(), "Enter");
    expect(onChange).toHaveBeenCalledTimes(1);
    const cells = (onChange.mock.calls[0]![0] as WorkbookData).sheets[0].cells;
    expect([cells.B1.computedValue, cells.A2.value]).toEqual([2, "x"]);
  });

  it("is called once for an edit, an undo, a redo and a new sheet", async () => {
    const onChange = vi.fn();
    mount(<SheetWorkbook defaultData={book()} onChange={onChange} rowCount={3} columnCount={3} />);
    await press(grid(), "x");
    await press(editor(), "Enter");
    await press(grid(), "z", { ctrlKey: true });
    await press(grid(), "y", { ctrlKey: true });
    act(() => host.querySelector<HTMLElement>('[aria-label="Add sheet"]')!.click());
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it("is not called when a sheet is renamed to its own name", () => {
    const onChange = vi.fn();
    mount(<SheetWorkbook defaultData={book()} onChange={onChange} rowCount={3} columnCount={3} />);
    act(() => void tab("S").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
    act(() => void host.querySelector("[aria-label='Rename sheet S']")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("the sheet being shown, when the parent holds the workbook", () => {
  let set: (next: (w: WorkbookData) => WorkbookData) => void;
  let held: WorkbookData;
  function Host() {
    const [data, setData] = useState(book());
    set = setData;
    held = data;
    return <SheetWorkbook data={data} onChange={setData} rowCount={2} columnCount={2} />;
  }
  const withA2 = (w: WorkbookData): WorkbookData => ({ ...w, sheets: w.sheets.map((s) => ({ ...s, cells: { ...s.cells, A2: { value: "agent" } } })) });

  it("stays when the parent changes cells", () => {
    mount(<Host />);
    act(() => tab("T").click());
    act(() => set(withA2));
    expect(shown(0)).toBe("second");
    expect(shown(2)).toBe("agent");
  });

  it("follows the parent when it asks for a sheet", () => {
    mount(<Host />);
    act(() => tab("T").click());
    act(() => set((w) => ({ ...w, activeSheetId: "s" })));
    expect(tab("S").getAttribute("aria-selected")).toBe("true");
    act(() => set((w) => ({ ...withA2(w), activeSheetId: "t" })));
    expect(tab("T").getAttribute("aria-selected")).toBe("true");
  });

  it("opens another file on the sheet it names", () => {
    mount(<Host />);
    act(() => tab("T").click());
    act(() => set(() => ({ activeSheetId: "s", sheets: [sheet("s", { A1: { value: "new" } }), { ...sheet("t", {}), name: "Other" }] })));
    expect(shown(0)).toBe("new");
  });

  it("is in the workbook that the next edit reports", async () => {
    mount(<Host />);
    act(() => tab("T").click());
    expect(held.activeSheetId).toBe("s");
    await press(grid(), "x");
    await press(editor(), "Enter");
    expect(held.activeSheetId).toBe("t");
  });
});

describe("copy and paste", () => {
  let cells: () => Record<string, CellData>;
  function Probe() {
    const { activeSheet } = useSpreadsheet();
    cells = () => activeSheet.cells;
    return null;
  }
  const open = (data: Record<string, CellData>, props = {}) =>
    mount(<SheetWorkbook defaultData={book(data)} toolbarExtra={<Probe />} rowCount={6} columnCount={4} {...props} />);

  it.each<[string, CellData, CellData]>([
    ["text that is a formula", { value: "=B9" }, { value: "=B9" }],
    ["text that is a number", { value: "12" }, { value: "12" }],
    ["text with leading zeros", { value: "007" }, { value: "007" }],
    ["text TRUE", { value: "TRUE" }, { value: "TRUE" }],
    ["text with a line end and a tab", { value: "a\nb\tc" }, { value: "a\nb\tc" }],
    ["a number", { value: 12.5 }, { value: 12.5 }],
    ["true", { value: true }, { value: true }],
    ["the result of a formula", { value: null, formula: "1+1" }, { value: 2 }],
    ["a result that is formula text", { value: null, formula: '"="&"A1"' }, { value: "=A1" }],
  ])("inside the grid keeps %s", async (_, from, to) => {
    open({ A1: from });
    await copy();
    await press(grid(), "ArrowDown");
    await press(grid(), "ArrowRight");
    await paste();
    expect(cells().B2).toEqual(to);
    expect(cells().A1.value).toEqual(from.value);
  });

  it("does not paste a formula with no result as its text", async () => {
    open({ A1: { value: "=C5", formula: "C5" } });
    await copy();
    await press(grid(), "ArrowDown");
    await paste();
    expect(cells().A2).toBeUndefined();
  });

  it("is one undo step, and none when it changes nothing", async () => {
    open({ A1: { value: "a" }, A2: { value: "12" } });
    await press(grid(), "ArrowDown", { shiftKey: true });
    await copy();
    await paste();
    expect(undo().disabled).toBe(true);
    await press(grid(), "ArrowRight");
    await paste();
    expect([cells().B1, cells().B2]).toEqual([{ value: "a" }, { value: "12" }]);
    act(() => undo().click());
    expect([cells().B1, cells().B2]).toEqual([undefined, undefined]);
    expect(undo().disabled).toBe(true);
  });

  it.each([
    ["Windows line ends", "one\r\n12\r\n"],
    ["Unix line ends", "one\n12\n"],
    ["no line end after the last line", "one\r\n12"],
  ])("from outside with %s gives two cells", async (_, text) => {
    open({ A3: { value: "stays" } });
    clipboard = text;
    await paste();
    expect(cells()).toEqual({ A1: { value: "one" }, A2: { value: 12 }, A3: { value: "stays" } });
  });

  it("from outside follows the rules of typing", async () => {
    open({ D1: { value: null, format: { displayFormat: "text" } } });
    clipboard = "007\t=1+1\ttrue\t=1+1\r\n";
    await paste();
    expect(cells().A1).toEqual({ value: "007" });
    expect(cells().B1).toMatchObject({ formula: "1+1", computedValue: 2 });
    expect(cells().C1).toEqual({ value: true });
    expect(cells().D1).toEqual({ value: "=1+1", format: { displayFormat: "text" } });
  });

  it("changes nothing in a read-only grid", async () => {
    open({ A1: { value: "a" } }, { readOnly: true });
    clipboard = "x";
    await paste();
    expect(cells().A1).toEqual({ value: "a" });
  });
});

describe("one edit in a .csv", () => {
  it("changes only that field", async () => {
    const csv = "id,007,+6421000000,1.50\n12345678901234567890,1e5,true,=A1\n2026-01-02,,word,1234.5";
    let last = csvToWorkbook(csv);
    mount(<SheetWorkbook data={last} onChange={(d) => (last = d)} rowCount={4} columnCount={5} />);
    await press(grid(), "x");
    await press(editor(), "Enter");
    expect(workbookToCSV(last)).toBe(csv.replace("id", "x"));
  });
});

describe("the focus after an edit", () => {
  it.each(["Enter", "Tab", "Escape"])("goes back to the grid on %s", async (key) => {
    const onChange = vi.fn();
    mount(<SheetWorkbook defaultData={book({ A1: { value: "007" } })} onChange={onChange} rowCount={3} columnCount={3} />);
    grid().focus();
    await press(grid(), "Enter");
    expect(document.activeElement).toBe(editor());
    // Past the time in which the editor ignores a blur.
    await act(async () => void (await new Promise((done) => setTimeout(done, 120))));
    await press(editor(), key);
    expect(editor()).toBeNull();
    expect(document.activeElement).toBe(grid());

    await press(document.activeElement!, "Enter");
    expect(editor().value).toBe(key === "Escape" ? "007" : "");
    expect(onChange).not.toHaveBeenCalled();
  });
});
