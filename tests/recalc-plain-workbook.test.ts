import { describe, expect, it } from "vitest";
import { recalculateWorkbook } from "../src/engine/recalc";
import { createEmptySheet, type CellMap, type WorkbookData } from "../src/types/sheet";

const workbook = (...maps: CellMap[]): WorkbookData => ({
  activeSheetId: "sheet-0",
  sheets: maps.map((cells, index) => ({ ...createEmptySheet(`sheet-${index}`, `Sheet ${index}`), cells })),
});

describe("plain workbook recalculation", () => {
  it("retains an empty workbook and every object in an uncalculated workbook", () => {
    const empty = { activeSheetId: "", sheets: [] };
    expect(recalculateWorkbook(empty)).toBe(empty);
    const data = workbook(
      { A1: { value: 27 }, B2: { value: "=SUM(A1:A2)" } },
      { C3: { value: null }, D4: { value: true, formula: "", computedValue: "kept" } },
      {},
    );
    Object.freeze(data.sheets);
    Object.freeze(data);
    expect(recalculateWorkbook(data)).toBe(data);
    expect(data.sheets[1].cells.D4.computedValue).toBe("kept");
  });

  it("inspects each plain cell's formula at most once, on every sheet", () => {
    const visits = new Map<string, number>();
    const data = workbook(...Array.from({ length: 3 }, (_, sheet) =>
      Object.fromEntries(Array.from({ length: 4 }, (_, cell) => {
        const key = `${sheet}:${cell}`;
        return [`A${cell + 1}`, {
          value: cell,
          get formula(): undefined {
            visits.set(key, (visits.get(key) ?? 0) + 1);
            return undefined;
          },
        }];
      })),
    ));
    recalculateWorkbook(data);
    expect([...visits.values()]).toEqual(Array(12).fill(1));
  });

  it("enumerates each plain cell map only once", () => {
    let enumerations = 0;
    const cells = new Proxy({ A1: { value: "plain" }, A2: { value: 42 } }, {
      ownKeys(target) {
        enumerations++;
        return Reflect.ownKeys(target);
      },
    });
    recalculateWorkbook(workbook(cells));
    expect(enumerations).toBe(1);
  });

  it("ignores inherited formula properties just as the dependency graph does", () => {
    const cells: CellMap = Object.assign(Object.create({ Z99: { value: null, formula: "1+1" } }), {
      A1: { value: "own cell" },
    });
    const data = workbook(cells);
    expect(recalculateWorkbook(data)).toBe(data);
    expect(Object.hasOwn(cells, "Z99")).toBe(false);
  });

  it("does not cache a prior no-formula decision when cells change", () => {
    const data = workbook({ A1: { value: 3 }, A2: { value: null } });
    expect(recalculateWorkbook(data)).toBe(data);
    data.sheets[0].cells.A2.formula = "A1*2";
    const calculated = recalculateWorkbook(data);
    expect(calculated.sheets[0].cells.A2.computedValue).toBe(6);
    delete data.sheets[0].cells.A2.formula;
    expect(recalculateWorkbook(data)).toBe(data);
    expect(data.sheets[0].cells.A2.computedValue).toBeUndefined();
  });

  it("keeps formula answers, later-sheet dependencies, errors and original cells unchanged", () => {
    const data = workbook(
      { A1: { value: null, formula: "'Sheet 1'!A1+1" }, A2: { value: null, formula: "1/0" } },
      { A1: { value: null, formula: "'Sheet 2'!A1*2" }, A2: { value: null, formula: "A2+1" } },
      { A1: { value: 3 }, A2: { value: null, formula: "(" } },
    );
    const original = structuredClone(data);
    const result = recalculateWorkbook(data);
    expect(result.sheets.map((sheet) => [sheet.cells.A1.computedValue, sheet.cells.A2.computedValue]))
      .toEqual([[7, "#DIV/0!"], [6, "#CIRC!"], [undefined, "#ERROR!"]]);
    expect(data).toEqual(original);
    expect(result).not.toBe(data);
  });
});
