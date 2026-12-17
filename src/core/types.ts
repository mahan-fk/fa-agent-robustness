/**
 * Shared types and character constants for the fa-agent-robustness catalogue.
 *
 * Every fallible operation in this repo returns a Result so callers must
 * acknowledge failure paths explicitly. Character constants are centralized
 * because both the perturbation engine and the normalizer must agree on
 * exact code points.
 */

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export type DigitSystem = 'latin' | 'persian' | 'arabic-indic';

export const DIGIT_SYSTEMS: readonly DigitSystem[] = ['latin', 'persian', 'arabic-indic'];

export interface NormalizeOptions {
  /** Map Arabic code points for yeh and kaf to their Persian forms. */
  mapArabicChars: boolean;
  /** Rewrite every digit into one target digit system, preserving values. */
  unifyDigits: boolean;
  /** Target digit system used when unifyDigits is enabled. */
  digitTarget: DigitSystem;
  /** Strip bidi control marks (RLM, LRM, ALM). */
  stripBidi: boolean;
  /** Remove tatweel (kashida) stretching characters. */
  collapseTatweel: boolean;
  /** Apply the small ZWNJ compound canonicalization map. */
  zwnjCanonical: boolean;
}

export type PerturbationId =
  | 'zwnj-remove'
  | 'zwnj-insert'
  | 'yeh-arabic-to-persian'
  | 'kaf-arabic-to-persian'
  | 'digits-persian-to-arabic-indic'
  | 'digits-to-latin'
  | 'bidi-insert'
  | 'tatweel-insert';

export interface Perturbation {
  /** Stable machine identifier, also used as the row key in every table. */
  id: PerturbationId;
  /** Human readable description for tables and charts. */
  label: string;
  /** Pure and deterministic: same input always yields the same output. */
  apply: (text: string) => string;
}

export interface NullResult {
  /** Name of the eval that produced the null result. */
  eval: string;
  /** Perturbation that was inactive for that eval. */
  perturbation: PerturbationId;
  /** Why the score is null instead of a number. */
  reason: string;
}

export type EvalScores = Record<PerturbationId, number | null>;

export interface EvalOutcome {
  /** Scores on perturbed inputs, before any normalization. */
  before: EvalScores;
  /** Scores after applying the eval's normalization pipeline. */
  after: EvalScores;
  /** Perturbations that never fire on this eval's corpus. */
  nulls: NullResult[];
}

// ---------------------------------------------------------------------------
// Character constants
// ---------------------------------------------------------------------------

export const ZWNJ = '‌';
export const RLM = '‏';
export const LRM = '‎';
export const ALM = '؜';
export const TATWEEL = 'ـ';

export const LATIN_DIGITS = '0123456789';
export const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/**
 * Persian letter ranges. Deliberately excludes tatweel (U+0640), the
 * diacritics block (U+064B to U+065F) and the bidi marks, so that shape
 * checks treat stretched or marked text as invalid. Includes the Arabic
 * block letters (Arabic yeh U+064A, Arabic kaf U+0643) because they occur
 * in copy-pasted Persian text.
 */
export const PERSIAN_LETTER_RANGES =
  '\\u0621-\\u063A\\u0641-\\u064A\\u067E\\u0686\\u0698\\u06A9\\u06AF\\u06CC';

export const PERSIAN_LETTER_CLASS = `[${PERSIAN_LETTER_RANGES}]`;

export const PERSIAN_DIGIT_CLASS = '[\\u06F0-\\u06F9]';
export const ARABIC_INDIC_DIGIT_CLASS = '[\\u0660-\\u0669]';
export const LATIN_DIGIT_CLASS = '[0-9]';

/** All three digit systems in use in Persian text, in canonical order. */
export const ALL_DIGIT_CLASS = '[\\u06F0-\\u06F9\\u0660-\\u06690-9]';
