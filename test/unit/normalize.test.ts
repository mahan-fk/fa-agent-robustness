import { describe, expect, test } from 'bun:test';
import * as fc from 'fast-check';
import { AGENT_TURNS } from '../../fixtures/agentTurns';
import { SENTENCES } from '../../fixtures/sentences';
import {
  DEFAULT_NORMALIZE_OPTIONS,
  digitValue,
  NO_NORMALIZE_OPTIONS,
  normalize,
  sortedDigitValues,
} from '../../src/core/normalize';
import { PERTURBATIONS } from '../../src/core/perturb';
import type { NormalizeOptions } from '../../src/core/types';

function ok(text: string, options?: Partial<NormalizeOptions>): string {
  const result = normalize(text, options);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.value;
}

/**
 * Fixed alphabet covering every digit system, both yeh and kaf variants,
 * ZWNJ, all three bidi marks, tatweel, and a spread of Persian and ASCII
 * characters. Properties draw their inputs only from this alphabet.
 */
const ALPHABET = [
  'س',
  'ل',
  'ا',
  'م',
  'خ',
  'و',
  'ه',
  'ن',
  'ت',
  'ب',
  'ی',
  'ک',
  'گ',
  'پ',
  'چ',
  'ژ',
  'ر',
  'ز',
  'ش',
  'د',
  'ف',
  'ع',
  'آ',
  'ي',
  'ك',
  '\u200C',
  '\u200F',
  '\u200E',
  '\u061C',
  '\u0640',
  ' ',
  '،',
  '.',
  '/',
  '?',
  '@',
  '0',
  '1',
  '5',
  '9',
  '۰',
  '۱',
  '۵',
  '۹',
  '٠',
  '١',
  '٥',
  '٩',
  'a',
  'Z',
] as const;

const arbText = fc
  .array(fc.constantFrom(...ALPHABET), { maxLength: 80 })
  .map((chars) => chars.join(''));

const SINGLE_RULE_COMBOS: Partial<NormalizeOptions>[] = (
  ['mapArabicChars', 'unifyDigits', 'stripBidi', 'collapseTatweel', 'zwnjCanonical'] as const
).map((rule) => ({ ...NO_NORMALIZE_OPTIONS, [rule]: true }));

const COMBOS: Partial<NormalizeOptions>[] = [
  {},
  NO_NORMALIZE_OPTIONS,
  ...SINGLE_RULE_COMBOS,
  { digitTarget: 'persian' },
  { digitTarget: 'arabic-indic' },
  { ...NO_NORMALIZE_OPTIONS, unifyDigits: true, digitTarget: 'persian' },
];

const arbCombo = fc.constantFrom(...COMBOS);

describe('property: normalize is idempotent for every option combination', () => {
  test('normalize(x) equals normalize(normalize(x))', () => {
    fc.assert(
      fc.property(arbText, arbCombo, (text, options) => {
        const once = ok(text, options);
        expect(ok(once, options)).toBe(once);
      }),
      { numRuns: 200 },
    );
  });
});

describe('property: normalize preserves the multiset of digit values', () => {
  test('sorted digit values are identical before and after normalization', () => {
    fc.assert(
      fc.property(arbText, arbCombo, (text, options) => {
        expect(sortedDigitValues(ok(text, options))).toEqual(sortedDigitValues(text));
      }),
      { numRuns: 200 },
    );
  });
});

describe('default rules', () => {
  test('strips bidi control marks', () => {
    expect(ok('\u200Fسلام\u200E دنیا\u061C')).toBe('سلام دنیا');
  });

  test('removes tatweel stretching', () => {
    expect(ok('س\u0640\u0640\u0640لام')).toBe('سلام');
  });

  test('maps Arabic yeh and kaf to Persian forms', () => {
    expect(ok('ولي و كتاب')).toBe('ولی و کتاب');
  });

  test('canonicalizes closed-up and space-separated compounds', () => {
    expect(ok('میخواهم')).toBe('می\u200Cخواهم');
    expect(ok('می می\u200Cخواهم')).toBe('می می\u200Cخواهم');
    expect(ok('می خواهم')).toBe('می\u200Cخواهم');
    expect(ok('آبوهوا')).toBe('آب\u200Cوهوا');
    expect(ok('هم\u200Cکار')).toBe('همکار');
  });

  test('collapses repeated ZWNJ and strips boundary ZWNJ', () => {
    expect(ok('سلام\u200C\u200Cدنیا')).toBe('سلام\u200Cدنیا');
    expect(ok('سلام\u200C دنیا')).toBe('سلام دنیا');
    expect(ok('\u200Cسلام')).toBe('سلام');
  });

  test('unifies digits to Latin by default, preserving values', () => {
    expect(ok('۰۹۱۲ و ٣٤٥ و 678')).toBe('0912 و 345 و 678');
  });

  test('honors the persian and arabic-indic digit targets', () => {
    expect(ok('123', { digitTarget: 'persian' })).toBe('۱۲۳');
    expect(ok('۱۲۳', { digitTarget: 'arabic-indic' })).toBe('١٢٣');
  });

  test('maps every digit system through every target without loss', () => {
    for (const target of ['latin', 'persian', 'arabic-indic'] as const) {
      const mixed = '۰۹۱۲۳٤٥۶۷۸۹0123456789';
      const out = ok(mixed, { digitTarget: target });
      expect(out.length).toBe(21);
      expect(sortedDigitValues(out)).toEqual(sortedDigitValues(mixed));
    }
  });

  test('returns the input unchanged when every rule is disabled', () => {
    const weird = 'ولي و \u200Fس\u0640لام\u200C\u200C ۰۹۱۲';
    expect(ok(weird, NO_NORMALIZE_OPTIONS)).toBe(weird);
  });

  test('normalizes the empty string to the empty string', () => {
    expect(ok('')).toBe('');
  });
});

describe('failure mode', () => {
  test('rejects an unknown digit target system', () => {
    const result = normalize('۱۲۳', { digitTarget: 'english' as never });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('unknown digit target system');
    }
  });
});

describe('round trip against the perturbation engine', () => {
  test('default normalization repairs every single perturbation of the anchor corpus sample', () => {
    const clean = 'می\u200Cخواهم این سفارش را لغو کنم';
    for (const p of PERTURBATIONS) {
      expect(ok(p.apply(clean))).toBe(clean);
    }
  });

  test('digit value helper recognizes all three systems', () => {
    expect(digitValue('۵')).toBe(5);
    expect(digitValue('٥')).toBe(5);
    expect(digitValue('5')).toBe(5);
    expect(digitValue('س')).toBe(-1);
  });
});

describe('fixture anchors are committed with real ZWNJ', () => {
  test('the sentence corpus carries the anchored ZWNJ compound', () => {
    expect(SENTENCES).toContain('می\u200Cخواهم این سفارش را لغو کنم');
    expect(SENTENCES).toContain('سلام، امروز هوا تهران صاف است');
  });

  test('agent turns carry canonical ZWNJ in user text', () => {
    const userTurn = AGENT_TURNS.find((turn) => turn.id === 'u2');
    expect(userTurn?.content).toBe('می\u200Cخواهم این سفارش را لغو کنم');
  });
});

describe('DEFAULT_NORMALIZE_OPTIONS sanity', () => {
  test('enables every rule with the Latin digit target', () => {
    expect(DEFAULT_NORMALIZE_OPTIONS).toEqual({
      mapArabicChars: true,
      unifyDigits: true,
      digitTarget: 'latin',
      stripBidi: true,
      collapseTatweel: true,
      zwnjCanonical: true,
    });
  });
});
