import { describe, expect, it } from "vitest";
import { csvToWorkbook, parseCSV, stringifyCSV, workbookToCSV } from "../src/engine/csv";
import { recalculateWorkbook } from "../src/engine/recalc";
import type { CellData } from "../src/types/cell";

/** Opening a .csv and saving it again gives the same fields back. */

const cellOf = (field: string): CellData => csvToWorkbook(`${field},x`).sheets[0].cells.A1;
const saved = (csv: string) => workbookToCSV(csvToWorkbook(csv));
const bookOf = (cells: Record<string, CellData>) => {
  const wb = csvToWorkbook("");
  wb.sheets[0].cells = cells;
  return wb;
};

const TEXT = [
  "007", "-007", "00.5", "1234567890123456", "12345678901234567890", "-12345678901234567890", "+15550100", "+5",
  "1e5", "12E5", "1E-7", ".5", "5.", "-0", "-0.0", "0x10", "0b11", "Infinity", "-Infinity", "NaN", " 12 ", " 12", "1e999",
  "TRUE", "false", "2024-05-05", "555-0100", "0.12345678901234567890", "123456789.123456789", "=1+1", "12 rooms",
  "1.00000000000",
];

describe("opening a .csv", () => {
  it.each(TEXT)("%j stays text and is saved as it was", (field) => {
    expect(cellOf(field)).toEqual({ value: field });
    expect(saved(`${field},x`)).toBe(`${field},x`);
  });

  it.each([
    ["0", 0], ["12", 12], ["-5", -5], ["123456789012345", 123456789012345], ["1234.56", 1234.56], ["-0.25", -0.25], ["0.0000001", 1e-7],
  ])("%s is a number and is saved as it was", (field, value) => {
    expect(cellOf(field)).toEqual({ value });
    expect(saved(`${field},x`)).toBe(`${field},x`);
  });

  it.each([["3.00", 3, 2], ["1.10", 1.1, 2], ["0.0", 0, 1], ["-12.500", -12.5, 3]])(
    "%s is a number that keeps its decimal places",
    (field, value, decimals) => {
      expect(cellOf(field)).toEqual({ value, format: { decimals } });
      expect(saved(`${field},x`)).toBe(`${field},x`);
    },
  );

  it("adds up what it reads as numbers", () => {
    const wb = csvToWorkbook("3.00\n1.10\n12");
    wb.sheets[0].cells.B1 = { value: null, formula: "SUM(A1:A3)" };
    expect(recalculateWorkbook(wb).sheets[0].cells.B1.computedValue).toBeCloseTo(16.1);
  });

  it("gives every field of a whole file back, twice over", () => {
    const csv = [["id", "note", "price"], ...TEXT.map((t, i) => [t, `a "quoted", ${i}\nline\r\nend\r`, "3.10"]), ["", "", "last"]];
    const text = stringifyCSV(csv);
    expect(parseCSV(text)).toEqual(csv);
    expect(saved(text)).toBe(text);
    expect(csvToWorkbook(saved(text))).toEqual(csvToWorkbook(text));
  });

  it("reads a long hostile field quickly", () => {
    const start = performance.now();
    for (const f of ["1".repeat(300_000), "1".repeat(300_000) + "x", "0." + "1".repeat(300_000), "1." + "0".repeat(300_000)]) expect(cellOf(f)).toEqual({ value: f });
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe("reading the fields of a .csv", () => {
  it.each([
    ["a quote inside a field", '5" pipe,x', [['5" pipe', "x"]]],
    ["quotes around a word", 'say "hi",2', [['say "hi"', "2"]]],
    ["a space before a quoted field", 'a, "b, c"', [["a", " b, c"]]],
    ["an empty quoted field", '"",x', [["", "x"]]],
    ["a quoted field that is a quote", '"""",x', [['"', "x"]]],
    ["Windows line ends", "a,1\r\nb,2\r\n", [["a", "1"], ["b", "2"]]],
    ["old Mac line ends", "a,1\rb,2\r", [["a", "1"], ["b", "2"]]],
    ["line ends inside quotes", '"a\r\nb\rc",1', [["a\r\nb\rc", "1"]]],
  ])("%s", (_, csv, rows) => {
    expect(parseCSV(csv)).toEqual(rows);
    expect(parseCSV(stringifyCSV(rows))).toEqual(rows);
  });

  it("keeps a byte order mark at the front of the file", () => {
    const bom = String.fromCharCode(0xfeff);
    for (const csv of [`${bom}name,sum\nAda,1`, `${bom}"a,b",c\n1,2`]) expect(saved(csv)).toBe(csv);
  });
});

describe("saving a .csv", () => {
  it("writes a number in full, not with an exponent", () => {
    expect(workbookToCSV(bookOf({ A1: { value: 1e-7 }, B1: { value: 1e21 }, C1: { value: -1.5e-9 }, D1: { value: 1.25e22 } }))).toBe(
      "0.0000001,1000000000000000000000,-0.0000000015,12500000000000000000000",
    );
  });

  it("never rounds a value to its decimal places", () => {
    expect(workbookToCSV(bookOf({ A1: { value: 3.14159, format: { decimals: 2 } }, B1: { value: 3, format: { decimals: 2, displayFormat: "currency" } } }))).toBe("3.14159,3");
    expect(workbookToCSV(bookOf({ A1: { value: 3, format: { decimals: 1000 } } }))).toBe("3");
  });

  it("writes TRUE and FALSE, as holy-sheet does", () => {
    expect(workbookToCSV(bookOf({ A1: { value: true }, B1: { value: false } }))).toBe("TRUE,FALSE");
  });

  it("quotes a carriage return", () => {
    expect(stringifyCSV([["a\rb", "c\r"]])).toBe('"a\rb","c\r"');
  });
});
