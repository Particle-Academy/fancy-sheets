/** Column-letter + row-number string, e.g. "A1", "BC42" */
export type CellAddress = string;

/** Primitive cell value */
export type CellValue = string | number | boolean | null;

/** Text alignment */
export type TextAlign = "left" | "center" | "right";

/** Display format for cell values */
export type CellDisplayFormat = "auto" | "text" | "number" | "date" | "datetime" | "percentage" | "currency";

/**
 * One border side: a color (a thin line), or what holy-sheet returns for any
 * other line, a style and color. Without a color it takes the color of the text.
 */
export type CellBorder = string | {
  style?: "thin" | "medium" | "thick" | "dashed" | "dotted" | "double";
  color?: string;
};

/** Cell formatting */
export interface CellFormat {
  bold?: boolean;
  italic?: boolean;
  textAlign?: TextAlign;
  /** Display format — controls how the value is rendered */
  displayFormat?: CellDisplayFormat;
  /**
   * Number of decimal places to display (for number/currency/percentage).
   * Unset, `number` shows 0, `currency` 2 and `percentage` 1: the places
   * holy-sheet writes into an exported file for the same format.
   */
  decimals?: number;
  /**
   * ISO 4217 code for `currency` display, e.g. "EUR" shows `€1,234.50`.
   * Defaults to USD. The symbols match holy-sheet's, so an exported file and
   * the grid agree; an unlisted code displays as itself, e.g. `NZD 1,234.50`.
   */
  currency?: string;
  /**
   * A raw spreadsheet number-format code, used when there is no `displayFormat`:
   * what holy-sheet's `read()` returns for a format in a file that no
   * `displayFormat` describes, e.g. `#,##0.00 "kr"`. Setting a `displayFormat`
   * replaces it. A code this package cannot render shows the plain value.
   *
   * A date has both: `displayFormat: "date"` and `formatCode: "d mmm yyyy"`. One
   * this package cannot render shows as `yyyy-mm-dd`.
   */
  formatCode?: string;
  /**
   * The spreadsheet's own date format 14 (with `date`) or 22 (with `datetime`),
   * which follows the settings of whoever opens the file and so has no code.
   * holy-sheet's `read()` returns it and its writer writes it back. It shows here
   * as the `displayFormat` alone does.
   */
  builtinFormat?: number;
  /** Background color (any CSS color value) */
  backgroundColor?: string;
  /** Font color (any CSS color value) */
  color?: string;
  /** Font size in pixels */
  fontSize?: number;
  /** Top border: a color (1px solid), or a line style and color */
  borderTop?: CellBorder;
  /** Right border */
  borderRight?: CellBorder;
  /** Bottom border */
  borderBottom?: CellBorder;
  /** Left border */
  borderLeft?: CellBorder;
  /** Custom CSS class(es) applied to the cell element */
  className?: string;
}

/** Cell comment */
export interface CellComment {
  /** Comment text */
  text: string;
  /** Author name (optional) */
  author?: string;
  /** Comment color — used for the corner triangle indicator and cell border (default: #f59e0b / amber-500) */
  color?: string;
}

/** Consumer-driven cell highlight — rendered as a visual overlay, independent of selection and format */
export interface CellHighlight {
  /** Border/outline color (any CSS color value) */
  color: string;
  /** Background tint — if omitted and color is hex, auto-derived at 10% opacity */
  backgroundColor?: string;
  /** Small label badge in the cell's top-left corner (e.g., "var", "lbl") */
  label?: string;
}

/** Map of cell addresses to their highlights */
export type CellHighlightMap = Record<string, CellHighlight>;

/** A single cell's complete data */
export interface CellData {
  /** The raw value (what the user typed) */
  value: CellValue;
  /** Formula string without leading "=", e.g. "SUM(A1:A5)" */
  formula?: string;
  /** Computed value after formula evaluation */
  computedValue?: CellValue;
  /** Display formatting */
  format?: CellFormat;
  /** Cell comment — shows a triangle indicator in the corner */
  comment?: CellComment;
  /** Consumer-defined metadata — the package stores but never reads this */
  meta?: Record<string, unknown>;
}
