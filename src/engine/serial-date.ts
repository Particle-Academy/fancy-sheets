/**
 * Spreadsheet serial dates: whole days since 1899-12-30, the time of day as the
 * fraction.
 *
 * Every conversion here is UTC arithmetic on the CALENDAR date. The engine used
 * `new Date(1899, 11, 30)` and local-time arithmetic, which is wrong wherever the
 * zone's offset today differs from its offset in 1899 or across daylight saving:
 * `DATE(2023,7,16)` was 45122 rather than 45123 in America/Chicago in summer and
 * in Asia/Kolkata all year, and every date cell showed the day after in
 * Pacific/Apia.
 *
 * Only `TODAY()` and `NOW()` read local time, because "today" is the user's.
 */

const EPOCH_MS = Date.UTC(1899, 11, 30);
export const DAY_MS = 86_400_000;

/** Serial of a calendar date. Months and days overflow as `DATE()` does: month 13 is January next year. */
export function serialFromCivil(year: number, monthIndex: number, day: number): number {
  const utc = new Date(0);
  utc.setUTCFullYear(year, monthIndex, day);
  utc.setUTCHours(0, 0, 0, 0);
  return Math.round((utc.getTime() - EPOCH_MS) / DAY_MS);
}

/** The calendar date of a serial's whole day, as a Date whose UTC fields are that date. */
export function dateOfSerial(serial: number): Date {
  return new Date(EPOCH_MS + Math.floor(serial) * DAY_MS);
}

/** Today's serial in the user's own time zone; with `withTime`, NOW(). */
export function serialOfLocal(now: Date, withTime: boolean): number {
  const day = serialFromCivil(now.getFullYear(), now.getMonth(), now.getDate());
  if (!withTime) return day;
  return day + (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 86400;
}

/**
 * Serial of the ISO text a date cell of a file holds, `YYYY-MM-DD` or
 * `YYYY-MM-DDTHH:MM:SSZ`, or null for any other text. The date and time are the
 * ones written: the `Z` holy-sheet ends a time with is not a time zone to move
 * them out of, since a spreadsheet date has none.
 */
export function serialOfIso(text: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?Z?)?$/.exec(text);
  if (!m) return null;
  const [year, month, day, hour, minute, second] = m.slice(1).map((part) => Number(part ?? 0));
  if (hour > 23 || minute > 59 || second > 59) return null;
  const serial = serialFromCivil(year, month - 1, day);
  const date = dateOfSerial(serial);
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null; // the 30th of February
  return serial + (hour * 3600 + minute * 60 + second) / 86400;
}

/** Serial of a date string: ISO text as above, anything else in local time, as the user typed it. */
export function serialOfString(text: string): number {
  const iso = serialOfIso(text.trim());
  if (iso !== null) return iso;
  const parsed = new Date(text);
  if (isNaN(parsed.getTime())) return NaN;
  return serialFromCivil(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/** Floor after rounding to 15 significant digits, so 971.9999999999997 is 972. */
export function approxFloor(value: number): number {
  return Math.floor(Number(value.toPrecision(15)));
}
