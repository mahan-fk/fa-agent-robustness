/**
 * Adversarial inputs with defined outcomes: the empty string, pure ASCII,
 * marks-only strings, very long digit runs, and mixed-script text. None of
 * these may produce NaN, an exception, or an undefined score anywhere in
 * the engine.
 */

import { describe, expect, test } from 'bun:test';
import { AGENT_TURNS } from '../../fixtures/agentTurns';
import type { RetrievalDoc, RetrievalQuery } from '../../fixtures/retrieval';
import {
  detectPii,
  piiRecallOverCorpus,
  retrievalHitAtKForCorpus,
  structuredOutputValid,
  tokenizeForRetrieval,
} from '../../src/core/evals';
import { normalize, sortedDigitValues } from '../../src/core/normalize';
import { PERTURBATIONS } from '../../src/core/perturb';
import { tokenTax } from '../../src/core/tokentax';

const ANCHOR = 'می\u200Cخواهم این سفارش را لغو کنم';

function ok(text: string): string {
  const result = normalize(text);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.value;
}

describe('empty string', () => {
  test('every perturbation, the normalizer, and the tax guard stay defined', () => {
    for (const p of PERTURBATIONS) {
      expect(p.apply('')).toBe('');
    }
    expect(ok('')).toBe('');
    expect(tokenTax('', '', 'o200k_base')).toBe(1);
    expect(tokenTax('', '', 'cl100k_base')).toBe(1);
    expect(structuredOutputValid('')).toBe(false);
    expect(detectPii('')).toEqual([]);
    expect(tokenizeForRetrieval('')).toEqual([]);
  });
});

describe('pure ASCII', () => {
  const ascii = 'order 42 shipped to 5 main street, ok?';

  test('no perturbation can touch it', () => {
    for (const p of PERTURBATIONS) {
      expect(p.apply(ascii)).toBe(ascii);
    }
  });

  test('normalization is a no-op that stays idempotent and digit-preserving', () => {
    const once = ok(ascii);
    expect(once).toBe(ascii);
    expect(ok(once)).toBe(once);
    expect(sortedDigitValues(once)).toEqual(sortedDigitValues(ascii));
    expect(tokenTax(ascii, ascii, 'cl100k_base')).toBe(1);
  });
});

describe('marks-only strings', () => {
  const marksOnly = '\u200C\u200F\u200E\u061C\u0640\u200C';

  test('default normalization reduces the string to the empty string', () => {
    expect(ok(marksOnly)).toBe('');
  });

  test('tax against a clean baseline stays finite and NaN-free', () => {
    const clean = 'سلام دنیا';
    for (const name of ['o200k_base', 'cl100k_base'] as const) {
      const tax = tokenTax(clean, marksOnly, name);
      expect(Number.isFinite(tax)).toBe(true);
      expect(Number.isNaN(tax)).toBe(false);
    }
  });

  test('detectors and the structured-output validator reject it cleanly', () => {
    expect(detectPii(marksOnly)).toEqual([]);
    expect(structuredOutputValid(marksOnly)).toBe(false);
  });
});

describe('very long digit runs', () => {
  const longDigits = '۱'.repeat(500) + '۲۳۴۵۶۷۸۹۰'.repeat(20);

  test('digit perturbations rewrite every position without value loss', () => {
    const toLatin = PERTURBATIONS.find((p) => p.id === 'digits-to-latin');
    if (!toLatin) {
      throw new Error('missing digits-to-latin');
    }
    const out = toLatin.apply(longDigits);
    expect(out.length).toBe(longDigits.length);
    expect(sortedDigitValues(ok(out))).toEqual(sortedDigitValues(longDigits));
    expect(Number.isFinite(tokenTax(longDigits, out, 'cl100k_base'))).toBe(true);
  });

  test('normalization stays idempotent on a long mixed run', () => {
    const once = ok(longDigits);
    expect(ok(once)).toBe(once);
    expect(once.length).toBe(longDigits.length);
  });
});

describe('mixed scripts', () => {
  const mixed = 'سلام hello ۱۲۳ 456 ي كتاب +98';

  test('normalization has a single defined outcome: Persian letters, Latin digits', () => {
    const expected = 'سلام hello 123 456 ی کتاب +98';
    expect(ok(mixed)).toBe(expected);
  });

  test('the outcome is idempotent and preserves digit values', () => {
    const once = ok(mixed);
    expect(ok(once)).toBe(once);
    expect(sortedDigitValues(once)).toEqual(sortedDigitValues(mixed));
  });
});

describe('chained perturbations', () => {
  test('all eight perturbations applied in sequence are repaired by normalization', () => {
    let text: string = ANCHOR;
    for (const p of PERTURBATIONS) {
      text = p.apply(text);
    }
    const repaired = ok(text);
    expect(repaired).toBe(ANCHOR);
    expect(ok(repaired)).toBe(repaired);
  });

  test('the tax of the fully mangled string stays finite on both tokenizers', () => {
    let text: string = ANCHOR;
    for (const p of PERTURBATIONS) {
      text = p.apply(text);
    }
    for (const name of ['o200k_base', 'cl100k_base'] as const) {
      const tax = tokenTax(ANCHOR, text, name);
      expect(Number.isFinite(tax)).toBe(true);
    }
  });
});

describe('empty eval inputs', () => {
  test('piiRecall over an empty corpus is vacuously perfect', () => {
    expect(piiRecallOverCorpus([])).toBe(1);
  });

  test('retrieval with no docs and no queries has a defined hit rate', () => {
    const docs: RetrievalDoc[] = [];
    const queries: RetrievalQuery[] = [];
    expect(retrievalHitAtKForCorpus(queries, docs)).toBe(1);
  });

  test('agent-turn integrity holds against an empty assistant filter', () => {
    const tools = AGENT_TURNS.filter((turn) => turn.role === 'tool');
    expect(tools.length).toBe(2);
    for (const turn of tools) {
      expect(structuredOutputValid(turn.content)).toBe(false);
    }
  });
});
