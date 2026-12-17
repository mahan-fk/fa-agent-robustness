import { describe, expect, test } from 'bun:test';
import { PERTURBATIONS } from '../../src/core/perturb';
import { TOKENIZER_NAMES, tokenCount, tokenizer, tokenTax } from '../../src/core/tokentax';

describe('token counting', () => {
  test('the empty string is zero tokens on both tokenizers', () => {
    expect(tokenCount('', 'o200k_base')).toBe(0);
    expect(tokenCount('', 'cl100k_base')).toBe(0);
  });

  test('counts the anchor sentence as at least one token on both tokenizers', () => {
    const anchor = 'سلام، امروز هوا تهران صاف است';
    expect(tokenCount(anchor, 'o200k_base')).toBeGreaterThan(0);
    expect(tokenCount(anchor, 'cl100k_base')).toBeGreaterThan(0);
  });

  test('exposes both catalogued tokenizers', () => {
    expect(TOKENIZER_NAMES).toEqual(['o200k_base', 'cl100k_base']);
  });
});

describe('token tax guards', () => {
  test('an unchanged string taxes exactly 1', () => {
    const anchor = 'شماره تماس من ۰۹۱۲۳۴۵۶۷۸۹ است';
    expect(tokenTax(anchor, anchor, 'o200k_base')).toBe(1);
    expect(tokenTax(anchor, anchor, 'cl100k_base')).toBe(1);
  });

  test('empty input on either side yields 1, never NaN or Infinity', () => {
    expect(tokenTax('', 'سلام', 'o200k_base')).toBe(1);
    expect(tokenTax('سلام', '', 'cl100k_base')).toBe(1);
    expect(tokenTax('', '', 'o200k_base')).toBe(1);
  });

  test('marks-only perturbation stays finite', () => {
    const clean = 'سلام دنیا';
    const marked = '\u200Fسلام\u200E \u200Fدنیا\u200E';
    for (const name of TOKENIZER_NAMES) {
      const tax = tokenTax(clean, marked, name);
      expect(Number.isFinite(tax)).toBe(true);
      expect(tax).toBeGreaterThan(0);
    }
  });

  test('every perturbation of the anchor yields a finite tax on both tokenizers', () => {
    const anchor = 'می\u200Cخواهم این سفارش را لغو کنم';
    for (const name of TOKENIZER_NAMES) {
      for (const p of PERTURBATIONS) {
        const tax = tokenTax(anchor, p.apply(anchor), name);
        expect(Number.isFinite(tax)).toBe(true);
        expect(Number.isNaN(tax)).toBe(false);
      }
    }
  });
});

describe('lazy singletons', () => {
  test('each tokenizer is created once per process', () => {
    expect(tokenizer('o200k_base')).toBe(tokenizer('o200k_base'));
    expect(tokenizer('cl100k_base')).toBe(tokenizer('cl100k_base'));
    expect(tokenizer('o200k_base')).not.toBe(tokenizer('cl100k_base'));
  });
});
