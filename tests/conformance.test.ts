import { readFileSync } from "node:fs";
import { formatSummary, listSuites, loadSuite, runTable, suiteVersion, type ConformanceCase } from "@particle-academy/fancy-conformance";
import { expect, it } from "vitest";
import { formatCellValue } from "../src/engine/cell-display";
import { csvToWorkbook } from "../src/engine/csv";
import type { CellData } from "../src/types/cell";

/**
 * The shared rows from fancy-conformance that name this package. holy-sheet runs
 * the same ones, so a file and the grid agree on what a field and a number are.
 */

/** Moved deliberately, with the range in package.json. */
const PINNED_SUITE_VERSION = "0.75.0";

const SUITES: Record<string, { rows: number; run: (c: ConformanceCase) => unknown }> = {
  "spreadsheet/open-csv": {
    rows: 27,
    run: (c) => {
      const { cells } = csvToWorkbook((c.input as { csv: string }).csv).sheets[0];
      return Object.fromEntries(Object.entries(cells).map(([address, cell]) => [address, cell.value]));
    },
  },
  "spreadsheet/shown-number": {
    rows: 27,
    run: (c) => {
      const cell = c.input as unknown as CellData;
      return formatCellValue(cell.value, cell).replace(/^ +| +$/g, "");
    },
  },
};

it("runs the pinned suite version", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { devDependencies: Record<string, string> };
  expect(pkg.devDependencies["@particle-academy/fancy-conformance"]).toBe(`^${PINNED_SUITE_VERSION}`);
  expect(suiteVersion()).toBe(PINNED_SUITE_VERSION);
});

it("runs every suite that names this package", () => {
  const named = listSuites().filter((id) =>
    loadSuite(id).manifest.contract.implementations.some((i) => i.package === "@particle-academy/fancy-sheets"),
  );
  expect(named.sort()).toEqual(Object.keys(SUITES).sort());
});

it.each(Object.entries(SUITES))("agrees with %s", (suite, { rows, run }) => {
  const summary = runTable(suite, run, { language: "node" });
  console.info(`\n${formatSummary(summary)}`); // pass or fail: silence reads as coverage
  expect(summary.ok, formatSummary(summary)).toBe(true);
  expect([summary.passed, summary.skipped]).toEqual([rows, 0]);
});
