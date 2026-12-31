import { describe, expect, it } from "vitest";
import { workbookFromRead } from "../src/utils/workbook-from-read";

describe("reader conversion", () => {
  it("keeps field normalization and layout without mutating the read model", () => {
    const format = Object.freeze({ displayFormat: "currency", currency: "EUR", bold: true });
    const comment = Object.freeze({ text: "Example note", author: "Example" });
    const regions = [{ start: "A4", end: "B4" }];
    const source = Object.freeze({
      sheets: [Object.freeze({
        name: "Example",
        cells: Object.freeze({
          B2: Object.freeze({ value: 12, formula: "A1+2", computedValue: false, format, comment, ignored: "not a cell field" }),
          A1: Object.freeze({ value: 10, computedValue: 99 }),
          C3: Object.freeze({ formula: "", computedValue: 0 }),
          D4: "plain",
          E5: null,
        }),
        columnWidths: [90, 120], mergedRegions: regions, frozenRows: "2", frozenCols: 1,
      })],
    });
    const result = workbookFromRead(source);
    expect(result.sheets[0]).toEqual({
      id: "s0", name: "Example",
      cells: {
        B2: { value: 12, formula: "A1+2", computedValue: false, format, comment },
        A1: { value: 10 }, C3: { value: null, formula: "", computedValue: 0 },
        D4: { value: "plain" }, E5: { value: null },
      },
      columnWidths: { 0: 90, 1: 120 }, mergedRegions: regions, columnFilters: {}, frozenRows: 2, frozenCols: 1,
    });
    expect(Object.keys(result.sheets[0].cells)).toEqual(["B2", "A1", "C3", "D4", "E5"]);
    expect(result.sheets[0].cells.B2.format).toBe(format);
    expect(result.sheets[0].cells.B2.comment).toBe(comment);
    expect(result.sheets[0].mergedRegions).toBe(regions);
    expect(result.sheets[0].cells.B2).not.toBe(source.sheets[0].cells.B2);
    expect(source.sheets[0].cells.B2.ignored).toBe("not a cell field");
    expect(workbookFromRead(source)).toEqual(result);
  });

  it("uses only own enumerable string cell keys, in their existing order", () => {
    const cells = Object.create({ Z99: { value: "inherited" } }) as Record<string | symbol, unknown>;
    cells.C3 = { value: "first" };
    let reads = 0;
    Object.defineProperty(cells, "A1", { enumerable: true, get: () => { reads++; return { value: "second" }; } });
    Object.defineProperty(cells, "B2", { enumerable: false, value: { value: "hidden" } });
    cells[Symbol("not a cell address")] = { value: "symbol" };
    const result = workbookFromRead({ sheets: [{ name: "Example", cells }] }).sheets[0].cells;
    expect(Object.keys(result)).toEqual(["C3", "A1"]);
    expect(result).toEqual({ C3: { value: "first" }, A1: { value: "second" } });
    expect(reads).toBe(1);
  });

  it.each([null, [], "not a cell map", 42])("keeps the empty-map behavior for %j", (cells) => {
    const result = workbookFromRead({ sheets: [{ name: "Example", cells }] });
    expect(result.sheets[0].cells).toEqual({});
    expect(result.activeSheetId).toBe("s0");
  });

  it.each([null, [], {}, { sheets: null }, { sheets: [] }])("keeps an empty workbook for %j", (source) => {
    expect(workbookFromRead(source)).toEqual({ sheets: [], activeSheetId: "s0" });
  });

  it("keeps the unnamed-currency normalization and original format", () => {
    const format = Object.freeze({ displayFormat: "currency", bold: true });
    const result = workbookFromRead({ sheets: [{ name: "Example", cells: { A1: { value: 12, format } } }] });
    expect(result.sheets[0].cells.A1).toEqual({ value: 12, format: { displayFormat: "number", bold: true, decimals: 2 } });
    expect(format.displayFormat).toBe("currency");
  });

  it("does not truncate a large cell map or keep unrecognized cell fields", () => {
    const count = 30_000;
    const cells = Object.fromEntries(Array.from({ length: count }, (_, index) => [`A${index + 1}`, { value: index, ignored: true }]));
    const result = workbookFromRead({ sheets: [{ name: "Example", cells }] }).sheets[0].cells;
    expect(Object.keys(result)).toHaveLength(count);
    expect(result.A1).toEqual({ value: 0 });
    expect(result[`A${count}`]).toEqual({ value: count - 1 });
  });
});
