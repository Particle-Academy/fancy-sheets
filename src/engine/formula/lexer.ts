import type { FormulaToken } from "../../types/formula";

/** Where a formula names a sheet: `text.slice(start, end)` is the name as written, with its `!`. */
export interface SheetNameSpan {
  start: number;
  end: number;
  /** Without quotes, and with a doubled apostrophe as one. `One:Three` names several sheets. */
  name: string;
  quoted: boolean;
}

const isDigit = (ch: string | undefined): boolean => ch !== undefined && ch >= "0" && ch <= "9";
const isLetter = (ch: string | undefined): boolean => ch !== undefined && ((ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z"));
/** What a sheet name without quotes can hold, beside the spaces and the colon of several sheets. */
const isNameChar = (ch: string | undefined): boolean =>
  ch !== undefined && (isLetter(ch) || isDigit(ch) || ch === "_" || ch === "." || (ch > "\u007f" && /[\p{L}\p{N}\p{M}\p{Cs}]/u.test(ch)));

const ERROR_LITERAL = /#(?:REF!|N\/A|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!)/iy;
const ABSOLUTE = /\$?[A-Za-z]{1,3}\$?\d{1,7}(?::\$?[A-Za-z]{1,3}\$?\d{1,7})?(?![A-Za-z0-9_$])/y;

function matchAt(pattern: RegExp, input: string, at: number): string | null {
  pattern.lastIndex = at;
  return pattern.exec(input)?.[0] ?? null;
}

export function lexFormula(input: string): FormulaToken[] {
  return scanFormula(input).tokens;
}

/**
 * The tokens of a formula, and every place in it that names a sheet. Renaming a
 * sheet works from the same pass that calculates, so the two cannot disagree
 * about what is a reference and what is text. One pass: formulas come from files.
 */
export function scanFormula(input: string): { tokens: FormulaToken[]; sheets: SheetNameSpan[] } {
  const tokens: FormulaToken[] = [];
  const sheets: SheetNameSpan[] = [];
  const len = input.length;
  let i = 0;
  // Up to here a name was looked for and there is none, from any start.
  let noNameBefore = 0;

  /** The sheet name at `start`, up to and including its `!`, or null. */
  function sheetNameAt(start: number): SheetNameSpan | null {
    if (start < noNameBefore) return null;
    let at = start;
    if (input[at] === "'") {
      let name = "";
      at++;
      while (at < len) {
        const close = input.indexOf("'", at);
        if (close === -1) {
          at = len;
          break;
        }
        name += input.slice(at, close);
        at = close + 1;
        if (input[at] !== "'") {
          if (input[at] === "!" && name !== "") return { start, end: at + 1, name, quoted: true };
          break;
        }
        name += "'";
        at++;
      }
      noNameBefore = at;
      return null;
    }
    // `[Book.xlsx]Two!A1`: a sheet of another file, never one of this workbook.
    if (input[at] === "[") {
      at++;
      while (at < len && !"[]!'\"".includes(input[at])) at++;
      if (input[at] !== "]") {
        noNameBefore = at;
        return null;
      }
      at++;
    } else if (!isNameChar(input[at])) {
      return null;
    }
    while (isNameChar(input[at]) || input[at] === " " || input[at] === ":") at++;
    if (input[at] === "!") return { start, end: at + 1, name: input.slice(start, at).trimEnd(), quoted: false };
    noNameBefore = at;
    return null;
  }

  /** The letters, digits and `$` of one end of a reference at `i`, without the `$`. */
  function readRef(): string {
    const start = i;
    while (i < len && (isLetter(input[i]) || isDigit(input[i]) || input[i] === "$")) i++;
    return input.slice(start, i).replace(/[$]/g, "");
  }

  while (i < len) {
    const ch = input[i];

    // Whitespace
    if (ch === " " || ch === "\t") { i++; continue; }

    // Cross-sheet reference: Name!A1, Name!A1:B5, 'A name'!A1
    const sheet = sheetNameAt(i);
    if (sheet) {
      sheets.push(sheet);
      i = sheet.end;
      const ref1 = readRef();
      if (input[i] !== ":") {
        tokens.push({ type: "sheetCellRef", value: sheet.name + "!" + ref1.toUpperCase(), position: sheet.start });
        continue;
      }
      i++;
      // Two!A1:Two!B5 says the name twice.
      const second = sheetNameAt(i);
      if (second) {
        sheets.push(second);
        i = second.end;
      }
      const ref2 = readRef();
      if (second && second.name.toLowerCase() !== sheet.name.toLowerCase()) {
        tokens.push({ type: "string", value: "#REF!", position: sheet.start });
      } else {
        tokens.push({ type: "sheetRangeRef", value: sheet.name + "!" + ref1 + ":" + ref2, position: sheet.start });
      }
      continue;
    }
    // Quotes that name no sheet mean nothing in a formula.
    if (ch === "'") { i = noNameBefore; continue; }

    // An error, which is what a reference to a removed sheet is: #REF!A1:B5
    if (ch === "#") {
      const error = matchAt(ERROR_LITERAL, input, i);
      if (error) {
        tokens.push({ type: "string", value: error.toUpperCase(), position: i });
        i += error.length;
        if (error.toUpperCase() === "#REF!") {
          readRef();
          if (input[i] === ":") {
            i++;
            if (input.startsWith("#REF!", i)) i += 5;
            readRef();
          }
        }
        continue;
      }
    }

    // $A$1, A$1:$B2
    if (ch === "$" || isLetter(ch)) {
      const ref = matchAt(ABSOLUTE, input, i);
      if (ref?.includes("$")) {
        const plain = ref.replace(/[$]/g, "").toUpperCase();
        tokens.push({ type: plain.includes(":") ? "rangeRef" : "cellRef", value: plain, position: i });
        i += ref.length;
        continue;
      }
    }

    // Number
    if (isDigit(ch) || (ch === "." && isDigit(input[i + 1]))) {
      const pos = i;
      while (i < len && (isDigit(input[i]) || input[i] === ".")) i++;
      if (i < len && (input[i] === "e" || input[i] === "E")) {
        i++;
        if (i < len && (input[i] === "+" || input[i] === "-")) i++;
        while (i < len && isDigit(input[i])) i++;
      }
      tokens.push({ type: "number", value: input.slice(pos, i), position: pos });
      continue;
    }

    // String. A quote inside one is written twice; a backslash is a backslash.
    if (ch === '"') {
      const pos = i;
      let value = "";
      i++;
      while (i < len) {
        const close = input.indexOf('"', i);
        value += input.slice(i, close === -1 ? len : close);
        i = close === -1 ? len : close + 1;
        if (close === -1 || input[i] !== '"') break;
        value += '"';
        i++;
      }
      tokens.push({ type: "string", value, position: pos });
      continue;
    }

    // Identifier (cell ref, range ref, function name, or boolean)
    if (isLetter(ch) || ch === "_") {
      const pos = i;
      i++;
      while (i < len && (isLetter(input[i]) || isDigit(input[i]) || input[i] === "_")) i++;
      const word = input.slice(pos, i);

      // Boolean
      if (word.toUpperCase() === "TRUE" || word.toUpperCase() === "FALSE") {
        tokens.push({ type: "boolean", value: word.toUpperCase(), position: pos });
        continue;
      }

      // Check for range ref: CELLREF:CELLREF
      if (i < len && input[i] === ":") {
        const colonPos = i;
        i++;
        const rangeStart = i;
        while (i < len && (isLetter(input[i]) || isDigit(input[i]))) i++;
        if (i > rangeStart) {
          tokens.push({ type: "rangeRef", value: word + ":" + input.slice(rangeStart, i), position: pos });
          continue;
        }
        i = colonPos;
      }

      // Check if it's a function call (followed by parenthesis)
      let j = i;
      while (j < len && input[j] === " ") j++;
      if (j < len && input[j] === "(") {
        tokens.push({ type: "function", value: word.toUpperCase(), position: pos });
        continue;
      }

      // Cell reference, or an unknown name, which reads as an empty cell
      tokens.push({ type: "cellRef", value: word.toUpperCase(), position: pos });
      continue;
    }

    // Operators
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^" || ch === "&") {
      tokens.push({ type: "operator", value: ch, position: i });
      i++;
      continue;
    }

    // Comparison operators
    if (ch === "=" || ch === "<" || ch === ">") {
      const pos = i;
      i++;
      if (i < len && (input[i] === "=" || input[i] === ">")) i++;
      tokens.push({ type: "operator", value: input.slice(pos, i), position: pos });
      continue;
    }

    // Parentheses
    if (ch === "(" || ch === ")") {
      tokens.push({ type: "paren", value: ch, position: i });
      i++;
      continue;
    }

    // Comma
    if (ch === ",") {
      tokens.push({ type: "comma", value: ",", position: i });
      i++;
      continue;
    }

    // Skip unknown
    i++;
  }

  return { tokens, sheets };
}
