import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CorpusName } from '../../src/core/corpora';
import { CORPUS_NAMES, corpusText } from '../../src/core/corpora';
import { PERTURBATIONS } from '../../src/core/perturb';
import { TOKENIZER_NAMES, tokenTax } from '../../src/core/tokentax';

const ROOT = join(import.meta.dir, '../..');

interface TaxResults {
  tokenTax: Record<string, Record<string, Record<string, number>>>;
  tokenTaxMedian: Record<string, Record<string, number>>;
  tokenTaxOverallMedian: Record<string, number>;
}

function committed(): TaxResults {
  return JSON.parse(readFileSync(join(ROOT, 'bench/results/results.json'), 'utf8')) as TaxResults;
}

describe('token-tax completeness (zero NaN, zero missing cells)', () => {
  test('both tokenizers cover every perturbation on every corpus', () => {
    const results = committed();
    for (const tokenizerName of TOKENIZER_NAMES) {
      for (const corpus of CORPUS_NAMES) {
        const row = results.tokenTax[tokenizerName]?.[corpus];
        expect(row).toBeDefined();
        for (const p of PERTURBATIONS) {
          const value = row?.[p.id];
          expect(value).toBeDefined();
          expect(typeof value).toBe('number');
          expect(Number.isFinite(value)).toBe(true);
          expect(Number.isNaN(value ?? Number.NaN)).toBe(false);
        }
      }
    }
  });

  test('recomputed taxes equal the committed cells exactly', () => {
    const results = committed();
    for (const tokenizerName of TOKENIZER_NAMES) {
      for (const corpus of CORPUS_NAMES) {
        const clean = corpusText(corpus as CorpusName);
        for (const p of PERTURBATIONS) {
          const recomputed = tokenTax(clean, p.apply(clean), tokenizerName);
          expect(results.tokenTax[tokenizerName]?.[corpus]?.[p.id]).toBe(recomputed);
        }
      }
    }
  });

  test('median cells exist and are finite for every tokenizer and perturbation', () => {
    const results = committed();
    for (const tokenizerName of TOKENIZER_NAMES) {
      for (const p of PERTURBATIONS) {
        const median = results.tokenTaxMedian[tokenizerName]?.[p.id];
        expect(median).toBeDefined();
        expect(Number.isFinite(median)).toBe(true);
      }
      expect(Number.isFinite(results.tokenTaxOverallMedian[tokenizerName])).toBe(true);
    }
  });

  test('the committed table has exactly 8 x 2 x 3 tax cells', () => {
    const results = committed();
    let cells = 0;
    for (const tokenizerName of TOKENIZER_NAMES) {
      for (const corpus of CORPUS_NAMES) {
        cells += Object.keys(results.tokenTax[tokenizerName]?.[corpus] ?? {}).length;
      }
    }
    expect(cells).toBe(48);
  });
});
