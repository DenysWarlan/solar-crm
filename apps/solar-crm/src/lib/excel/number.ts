/**
 * Locale-aware number normalization for Excel import (FR-20). Spreadsheets arrive
 * with either `1,234.56` (en) or `1.234,56` (de/eu) grouping. We normalize both
 * unambiguous forms; a genuinely ambiguous value is reported so the caller flags
 * it rather than guessing (SM-C2: never silently coerce bad data). Pure — no I/O.
 */

export type NumberParse =
  | { ok: true; value: number }
  | { ok: false; reason: string };

/**
 * Parse a spreadsheet cell (already a JS number, or a locale-formatted string)
 * into a JS number. Numbers pass through. Strings are normalized by inferring the
 * decimal separator from the last-seen `.`/`,`. Ambiguous cases (e.g. `1,234` —
 * could be 1234 or 1.234) are rejected, not guessed.
 */
export function parseLocaleNumber(input: unknown): NumberParse {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return { ok: false, reason: 'not a finite number' };
    return { ok: true, value: input };
  }
  if (typeof input !== 'string') {
    return { ok: false, reason: 'not a number' };
  }

  const trimmed = input.trim();
  if (trimmed === '') return { ok: false, reason: 'blank' };

  // Strip currency symbols and spaces (incl. non-breaking) but keep digits,
  // separators, and a leading sign.
  const cleaned = trimmed.replace(/[^0-9.,+-]/g, '');
  if (cleaned === '' || !/[0-9]/.test(cleaned)) {
    return { ok: false, reason: 'not a number' };
  }

  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');

  let normalized: string;
  if (lastDot === -1 && lastComma === -1) {
    normalized = cleaned;
  } else if (lastDot > -1 && lastComma > -1) {
    // Both present: the right-most separator is the decimal point.
    const decimalSep = lastDot > lastComma ? '.' : ',';
    const groupSep = decimalSep === '.' ? ',' : '.';
    normalized = cleaned.split(groupSep).join('').replace(decimalSep, '.');
  } else {
    // Only one kind of separator present.
    const sep = lastDot > -1 ? '.' : ',';
    const sepCount = cleaned.split(sep).length - 1;
    const afterSep = cleaned.slice(cleaned.lastIndexOf(sep) + 1);
    if (sepCount > 1) {
      // Repeated separator can only be a thousands grouping (e.g. 1.234.567).
      normalized = cleaned.split(sep).join('');
    } else if (afterSep.length === 3 && sep === ',') {
      // Single comma with exactly 3 trailing digits is ambiguous (1,234).
      return { ok: false, reason: 'ambiguous number format (use a clear decimal separator)' };
    } else {
      normalized = cleaned.replace(sep, '.');
    }
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) return { ok: false, reason: 'malformed number' };
  return { ok: true, value };
}
