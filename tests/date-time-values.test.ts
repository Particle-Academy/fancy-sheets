import { describe, expect, it } from "vitest";
import { formatCellValue } from "../src/engine/cell-display";
import { recalculateWorkbook } from "../src/engine/recalc";
import { workbookFromRead } from "../src/utils/workbook-from-read";
import type { CellFormat } from "../src/types/cell";

/**
 * A date cell of a file arrives as ISO text, with a time when the file's value
 * has one. The grid shows what the cell's format says, and a formula reads the
 * same day and time in every time zone.
 */
const show = (value: string, displayFormat: CellFormat["displayFormat"]) => formatCellValue(value, { value, format: { displayFormat } });

describe("a date with a time of day", () => {
  it("shows as its format says", () => {
    expect(show("1903-05-18T12:00:00Z", "date")).toBe("1903-05-18");
    expect(show("1903-05-18", "date")).toBe("1903-05-18");
    expect(show("1903-05-18T12:00:00Z", "datetime")).toBe("1903-05-18 12:00:00");
    expect(show("2024-05-05T23:59:59Z", "date")).toBe("2024-05-05");
    expect(show("1899-12-28T12:00:00Z", "date")).toBe("1899-12-28");
  });

  it("leaves text that is not one alone", () => {
    for (const text of ["TBD", "007", "2024-13-45", "2024-05-05T25:00:00Z", "5 May"]) expect(show(text, "date")).toBe(text);
    expect(formatCellValue("2024-05-05T18:00:00Z", { value: "2024-05-05T18:00:00Z" })).toBe("2024-05-05T18:00:00Z");
  });

  const result = (formula: string) => {
    const format = { displayFormat: "date" };
    const read = {
      sheets: [
        {
          name: "S",
          cells: {
            A1: { value: "2024-05-05T23:30:15Z", format },
            A2: { value: "2024-01-01T00:30:00Z", format },
            A3: { value: "2024-05-05", format },
            B1: { value: null, formula },
          },
        },
      ],
    };
    return recalculateWorkbook(workbookFromRead(read)).sheets[0].cells.B1.computedValue;
  };

  it.each([
    ['TEXT(A1,"hh:mm")', "23:30"], ["YEAR(A2)", 2024], ["MONTH(A2)", 1], ["DAY(A2)", 1], ["DAY(A1)", 5], ["WEEKDAY(A1)", 1],
    ["HOUR(A1)", 23], ["MINUTE(A1)", 30], ["SECOND(A1)", 15], ["HOUR(A3)", 0],
    ["A3+1", 45418], ["A3-A2", 45417 - 45292 - 0.5 / 24], ["A1>A3", true], ["A3<=A1", true], ["A3=DATE(2024,5,5)", true],
    ["A1=DATE(2024,5,5)", false], ["A3<>DATE(2024,5,5)", false], ["DATEDIF(A2,A1,\"D\")", 125], ["EDATE(A1,1)", 45448],
  ])("%s", (formula, expected) => {
    const got = result(formula);
    if (typeof expected === "number") expect(got).toBeCloseTo(expected, 9);
    else expect(got).toBe(expected);
  });

  it("does not make a number of other text", () => {
    expect(result('"abc"+1')).toBe("#VALUE!");
    expect(result('"2024-13-45"+1')).toBe("#VALUE!");
  });
});
