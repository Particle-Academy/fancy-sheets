// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SheetWorkbook } from "../src/components/SheetWorkbook/SheetWorkbook";
import { createEmptySheet, csvToWorkbook, workbookFromRead, type WorkbookData } from "../src";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Two sheets of one name make a formula that names it ambiguous, and a file a
 * spreadsheet application refuses to open. Names compare without regard to case.
 */

let roots: Root[] = [];
let last: WorkbookData | null = null;

function mount(names: string[]) {
  const sheets = names.map((name, i) => createEmptySheet(`s${i}`, name));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  last = null;
  const el: ReactElement = <SheetWorkbook defaultData={{ sheets, activeSheetId: "s0" }} onChange={(w: WorkbookData) => (last = w)} />;
  act(() => root.render(el));
  return host;
}

afterEach(() => {
  vi.useRealTimers();
  for (const r of roots) act(() => r.unmount());
  roots = [];
  document.body.innerHTML = "";
});

const tabs = (host: HTMLElement) => [...host.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
const add = (host: HTMLElement) => act(() => host.querySelector<HTMLElement>('[aria-label="Add sheet"]')!.click());
const input = (host: HTMLElement) => host.querySelector<HTMLInputElement>('input[aria-label^="Rename sheet"]');
const problem = (host: HTMLElement) => host.querySelector('[role="alert"]');

function type(host: HTMLElement, tab: number, name: string) {
  act(() => void host.querySelectorAll('[role="tab"]')[tab].dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
  const el = input(host)!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, name);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const press = (host: HTMLElement, key: string) => act(() => void input(host)!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

// Each test mounts a whole workbook, which takes seconds on a busy machine.
describe("adding a sheet", { timeout: 30_000 }, () => {
  it.each([
    [["Sheet 1", "Sheet 3"], "Sheet 2"],
    [["Sheet 2"], "Sheet 1"],
    [["Sheet 1", "sheet 2"], "Sheet 3"],
    [["Data"], "Sheet 1"],
  ])("to %j takes the first free number", (names, expected) => {
    const host = mount(names);
    add(host);
    expect(tabs(host)).toEqual([...names, expected]);
  });

  it("gives every sheet its own id, however fast they are added", () => {
    vi.useFakeTimers({ now: 1000 });
    const host = mount(["Sheet 1"]);
    add(host);
    add(host);
    add(host);
    expect(new Set(last!.sheets.map((s) => s.id)).size).toBe(4);
    expect(tabs(host)).toEqual(["Sheet 1", "Sheet 2", "Sheet 3", "Sheet 4"]);
  });
});

describe("renaming a sheet", { timeout: 30_000 }, () => {
  it.each([["data"], [" DATA "], [""], ["   "]])("to %j is refused, and the editor says why", (name) => {
    const host = mount(["Data", "Other"]);
    type(host, 1, name);
    expect(problem(host)!.textContent).toBe(name.trim() === "" ? "A sheet needs a name." : 'There is already a sheet named "Data".');
    expect(input(host)!.getAttribute("aria-invalid")).toBe("true");
    expect(input(host)!.getAttribute("aria-describedby")).toBe(problem(host)!.id);
    press(host, "Enter");
    expect(input(host), "the editor stays open").not.toBeNull();
    act(() => void input(host)!.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(tabs(host)).toEqual(["Data", "Other"]);
    expect(problem(host)).toBeNull();
    expect(last).toBeNull();
  });

  it("to its own name in other letters is allowed, and so is a free name", () => {
    const host = mount(["Data", "Other"]);
    type(host, 0, "DATA");
    expect(problem(host)).toBeNull();
    press(host, "Enter");
    type(host, 1, " Totals ");
    press(host, "Enter");
    expect(tabs(host)).toEqual(["DATA", "Totals"]);
  });
});

describe("opening a workbook", () => {
  const names = (list: unknown[]) => workbookFromRead({ sheets: list.map((name) => ({ name, cells: {} })) }).sheets.map((s) => s.name);

  it("keeps the names of a file as they are", () => {
    expect(names(["Q3", "Q3 ", "Sheet 9"])).toEqual(["Q3", "Q3 ", "Sheet 9"]);
  });

  it("names every sheet once", () => {
    expect(names([null, "Sheet1", "", "sheet2"])).toEqual(["Sheet3", "Sheet1", "Sheet4", "sheet2"]);
    expect(names(["Data", "data", "Data", "Data (2)"])).toEqual(["Data", "data (3)", "Data (4)", "Data (2)"]);
  });

  it("gives every sheet its own id", () => {
    const w = workbookFromRead({ sheets: [{ name: "a" }, { name: "a" }, null] });
    expect(new Set(w.sheets.map((s) => s.id)).size).toBe(3);
  });

  it("names the sheet of a .csv whose name is empty", () => {
    expect(csvToWorkbook("a", "").sheets[0].name).toBe("Sheet 1");
    expect(csvToWorkbook("a", "Prices").sheets[0].name).toBe("Prices");
  });
});
