/**
 * The perturbation engine: eight deterministic, pure text rewrites that
 * simulate the script variation real Persian users produce (or paste).
 *
 * Fixtures are always written in correct Persian; these functions derive
 * the variant forms from clean text so every measurement starts from a
 * known-good baseline.
 */

import type { Perturbation } from './types';
import {
  ALM,
  ARABIC_INDIC_DIGITS,
  LATIN_DIGITS,
  LRM,
  PERSIAN_DIGITS,
  PERSIAN_LETTER_CLASS,
  PERSIAN_LETTER_RANGES,
  RLM,
  TATWEEL,
  ZWNJ,
} from './types';

// Prefixes that canonically attach to a stem with ZWNJ (or, for the closed
// compounds such as ham-kar, are frequently seen both closed and split).
const ZWNJ_PREFIXES = '(نمی|می|بی|هم)';
// Suffixes that canonically attach with ZWNJ.
const ZWNJ_SUFFIXES = '(های|ها|ترین|تر)';

const ZWNJ_INSERT_PREFIX_RE = new RegExp(
  `(^|[^${PERSIAN_LETTER_RANGES}])${ZWNJ_PREFIXES}(?=[${PERSIAN_LETTER_RANGES}])`,
  'g',
);

const ZWNJ_INSERT_SUFFIX_RE = new RegExp(
  `([${PERSIAN_LETTER_RANGES}])${ZWNJ_SUFFIXES}(?![${PERSIAN_LETTER_RANGES}])`,
  'g',
);

const LETTER_RUN_RE = new RegExp(`${PERSIAN_LETTER_CLASS}+`, 'g');
const DIGIT_RUN_RE = /[\u06F0-\u06F9\u0660-\u0669]+/g;
const TATWEEL_TARGET_RE = new RegExp(`${PERSIAN_LETTER_CLASS}{2,}`, 'g');

function mapDigits(text: string, target: (value: number) => string): string {
  let out = '';
  for (const ch of text) {
    const persian = PERSIAN_DIGITS.indexOf(ch);
    if (persian >= 0) {
      out += target(persian);
      continue;
    }
    const arabicIndic = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (arabicIndic >= 0) {
      out += target(arabicIndic);
      continue;
    }
    out += ch;
  }
  return out;
}

export const PERTURBATIONS: readonly Perturbation[] = [
  {
    id: 'zwnj-remove',
    label: 'remove ZWNJ (U+200C)',
    apply: (text) => text.split(ZWNJ).join(''),
  },
  {
    id: 'zwnj-insert',
    label: 'insert ZWNJ at compound boundaries',
    apply: (text) =>
      text
        .replace(ZWNJ_INSERT_PREFIX_RE, `$1$2${ZWNJ}`)
        .replace(ZWNJ_INSERT_SUFFIX_RE, `$1${ZWNJ}$2`),
  },
  {
    id: 'yeh-arabic-to-persian',
    label: 'map Arabic yeh U+064A to Persian yeh U+06CC',
    apply: (text) => text.replace(/\u064A/g, '\u06CC'),
  },
  {
    id: 'kaf-arabic-to-persian',
    label: 'map Arabic kaf U+0643 to Persian kaf U+06A9',
    apply: (text) => text.replace(/\u0643/g, '\u06A9'),
  },
  {
    id: 'digits-persian-to-arabic-indic',
    label: 'map Persian digits to Arabic-Indic digits',
    apply: (text) => mapDigits(text, (value) => ARABIC_INDIC_DIGITS.charAt(value)),
  },
  {
    id: 'digits-to-latin',
    label: 'map all digit systems to Latin digits',
    apply: (text) => mapDigits(text, (value) => LATIN_DIGITS.charAt(value)),
  },
  {
    id: 'bidi-insert',
    label: 'insert bidi control marks (RLM, LRM, ALM)',
    apply: (text) =>
      text
        .replace(LETTER_RUN_RE, (run) => RLM + run + LRM)
        .replace(DIGIT_RUN_RE, (run) => run.charAt(0) + ALM + run.slice(1)),
  },
  {
    id: 'tatweel-insert',
    label: 'insert tatweel stretching (U+0640)',
    apply: (text) =>
      text.replace(TATWEEL_TARGET_RE, (run) => run.charAt(0) + TATWEEL.repeat(3) + run.slice(1)),
  },
];
