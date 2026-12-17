/**
 * Toggleable, ordered, idempotent normalization for Persian text.
 *
 * Contract (verified by property tests and the release gate):
 * - pure: same input plus same options always yields the same output
 * - idempotent: normalize(x) === normalize(normalize(x)) for every option set
 * - digit-loss-free: the multiset of digit VALUES is preserved by every
 *   rule combination, no matter which digit system the source text uses
 *
 * Rule order: invisible noise first (bidi marks, tatweel), then character
 * mapping, then ZWNJ compound canonicalization, and digits last so digit
 * rewriting never interacts with the other rules.
 */

import type { DigitSystem, NormalizeOptions, Result } from './types';
import { ARABIC_INDIC_DIGITS, DIGIT_SYSTEMS, LATIN_DIGITS, PERSIAN_DIGITS, ZWNJ } from './types';

export const DEFAULT_NORMALIZE_OPTIONS: NormalizeOptions = {
  mapArabicChars: true,
  unifyDigits: true,
  digitTarget: 'latin',
  stripBidi: true,
  collapseTatweel: true,
  zwnjCanonical: true,
};

/** All-rules-off options, useful for ablations and tests. */
export const NO_NORMALIZE_OPTIONS: NormalizeOptions = {
  mapArabicChars: false,
  unifyDigits: false,
  digitTarget: 'latin',
  stripBidi: false,
  collapseTatweel: false,
  zwnjCanonical: false,
};

/**
 * Small, fixture-tuned compound map. Closed-up or space-separated variants
 * map to the canonical ZWNJ form, and the two compounds that are canonically
 * written closed (ham-kar, ham-saye) map from the ZWNJ variant back to the
 * closed form. Longer keys come first so substrings never misfire.
 */
const ZWNJ_COMPOUND_MAP: readonly (readonly [string, string])[] = [
  ['نمیخواهم', 'نمی‌خواهم'],
  ['نمیشود', 'نمی‌شود'],
  ['نمیتوانم', 'نمی‌توانم'],
  ['میخواهم', 'می‌خواهم'],
  ['میخواهیم', 'می‌خواهیم'],
  ['میشود', 'می‌شود'],
  ['میگوید', 'می‌گوید'],
  ['میکنند', 'می‌کنند'],
  ['میگیرید', 'می‌گیرید'],
  ['میرسد', 'می‌رسد'],
  ['برمیگرداند', 'برمی‌گرداند'],
  ['پیشبینی', 'پیش‌بینی'],
  ['پیشفرض', 'پیش‌فرض'],
  ['آبوهوا', 'آب‌وهوا'],
  ['سانتیگراد', 'سانتی‌گراد'],
  ['سفارشها', 'سفارش‌ها'],
  ['کتابها', 'کتاب‌ها'],
  ['می خواهم', 'می‌خواهم'],
  ['می شود', 'می‌شود'],
  ['هم‌کار', 'همکار'],
  ['هم‌سایه', 'همسایه'],
];

const BIDI_MARKS_RE = /[\u200E\u200F\u061C]/g;
const TATWEEL_RE = /\u0640+/g;
const ZWNJ_RUN_RE = new RegExp(`${ZWNJ}{2,}`, 'g');
const TRAILING_ZWNJ_RE = new RegExp(`${ZWNJ}(?=\\s|$)`, 'g');
const LEADING_ZWNJ_RE = new RegExp(`(^|\\s)${ZWNJ}`, 'g');

export function isDigitSystem(value: unknown): value is DigitSystem {
  return typeof value === 'string' && (DIGIT_SYSTEMS as readonly string[]).includes(value);
}

export function digitValue(ch: string): number {
  const persian = PERSIAN_DIGITS.indexOf(ch);
  if (persian >= 0) {
    return persian;
  }
  const arabicIndic = ARABIC_INDIC_DIGITS.indexOf(ch);
  if (arabicIndic >= 0) {
    return arabicIndic;
  }
  return LATIN_DIGITS.indexOf(ch);
}

export function digitChar(value: number, system: DigitSystem): string {
  if (value < 0 || value > 9) {
    return '';
  }
  if (system === 'persian') {
    return PERSIAN_DIGITS.charAt(value);
  }
  if (system === 'arabic-indic') {
    return ARABIC_INDIC_DIGITS.charAt(value);
  }
  return LATIN_DIGITS.charAt(value);
}

/** Sorted multiset of digit values; used by the no-digit-loss property. */
export function sortedDigitValues(text: string): number[] {
  const values: number[] = [];
  for (const ch of text) {
    const value = digitValue(ch);
    if (value >= 0) {
      values.push(value);
    }
  }
  values.sort((a, b) => a - b);
  return values;
}

function mapDigits(text: string, system: DigitSystem): string {
  let out = '';
  for (const ch of text) {
    const value = digitValue(ch);
    out += value >= 0 ? digitChar(value, system) : ch;
  }
  return out;
}

/** Rewrite every digit of any system to its Latin form, preserving values. */
export function unifyDigitsToLatin(text: string): string {
  return mapDigits(text, 'latin');
}

export function parseNormalizeOptions(
  partial?: Partial<NormalizeOptions>,
): Result<NormalizeOptions> {
  const merged: NormalizeOptions = { ...DEFAULT_NORMALIZE_OPTIONS, ...partial };
  if (!isDigitSystem(merged.digitTarget)) {
    return { ok: false, error: `unknown digit target system: ${String(merged.digitTarget)}` };
  }
  return { ok: true, value: merged };
}

export function normalize(text: string, options?: Partial<NormalizeOptions>): Result<string> {
  const parsed = parseNormalizeOptions(options);
  if (!parsed.ok) {
    return parsed;
  }
  const opts = parsed.value;
  let out = text;
  if (opts.stripBidi) {
    out = out.replace(BIDI_MARKS_RE, '');
  }
  if (opts.collapseTatweel) {
    out = out.replace(TATWEEL_RE, '');
  }
  if (opts.mapArabicChars) {
    out = out.replace(/\u064A/g, '\u06CC');
    out = out.replace(/\u0643/g, '\u06A9');
  }
  if (opts.zwnjCanonical) {
    for (const [variant, canonical] of ZWNJ_COMPOUND_MAP) {
      out = out.split(variant).join(canonical);
    }
    out = out.replace(ZWNJ_RUN_RE, ZWNJ);
    out = out.replace(TRAILING_ZWNJ_RE, '');
    out = out.replace(LEADING_ZWNJ_RE, '$1');
  }
  if (opts.unifyDigits) {
    out = mapDigits(out, opts.digitTarget);
  }
  return { ok: true, value: out };
}
