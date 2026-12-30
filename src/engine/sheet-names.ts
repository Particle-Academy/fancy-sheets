import type { SheetData } from "../types/sheet";

/**
 * Sheet names are compared without regard to case, as spreadsheet applications
 * compare them: a file holding "Data" and "data" is one they refuse to open.
 */
const key = (name: string): string => name.toLowerCase();

/** Whether two names mean one sheet. */
export const sameSheetName = (a: string, b: string): boolean => a === b || key(a) === key(b);

/** The first free "Sheet N". */
export function freeSheetName(taken: Iterable<string>, prefix = "Sheet "): string {
  const used = new Set([...taken].map(key));
  let n = 1;
  while (used.has(key(`${prefix}${n}`))) n++;
  return `${prefix}${n}`;
}

/** Why a sheet cannot have this name, in words for the person typing it, or null when it can. */
export function sheetNameProblem(sheets: SheetData[], sheetId: string, name: string): string | null {
  if (name.trim() === "") return "A sheet needs a name.";
  const other = sheets.find((s) => s.id !== sheetId && key(s.name) === key(name.trim()));
  return other ? `There is already a sheet named "${other.name}".` : null;
}

/**
 * Names as a list may hold them, one per sheet: an empty one becomes the first
 * free "SheetN", and a repeated one gets a number after it. The first sheet of a
 * name keeps it, which is the sheet a formula naming it already reads.
 */
export function distinctSheetNames(names: string[]): string[] {
  const all = new Set(names.map(key));
  const used = new Set<string>();
  return names.map((name) => {
    let out = name;
    if (name.trim() === "") {
      out = freeSheetName([...all, ...used], "Sheet");
    } else if (used.has(key(name))) {
      let n = 2;
      while (all.has(key(`${name} (${n})`)) || used.has(key(`${name} (${n})`))) n++;
      out = `${name} (${n})`;
    }
    used.add(key(out));
    return out;
  });
}
