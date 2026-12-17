import { describe, expect, test } from 'bun:test';
import { AGENT_TURNS } from '../../fixtures/agentTurns';
import { PII_CORPUS } from '../../fixtures/pii';
import { RETRIEVAL_DOCS, RETRIEVAL_QUERIES } from '../../fixtures/retrieval';
import { TOOL_CALLS } from '../../fixtures/toolSchema';
import type { AllEvals } from '../../src/core/evals';
import {
  detectPii,
  EVAL_NAMES,
  piiRecallOverCorpus,
  retrievalHitAtKForCorpus,
  runAllEvals,
  structuredOutputValid,
  tokenizeForRetrieval,
  toolArgExactMatch,
} from '../../src/core/evals';
import { PERTURBATIONS } from '../../src/core/perturb';
import type { PerturbationId } from '../../src/core/types';

const ALL_IDS: PerturbationId[] = PERTURBATIONS.map((p) => p.id);

function assistantOutputs(): string[] {
  return AGENT_TURNS.filter((turn) => turn.role === 'assistant').map((turn) => turn.content);
}

describe('determinism', () => {
  test('same fixtures yield identical eval scores across runs', () => {
    const first: AllEvals = runAllEvals();
    const second: AllEvals = runAllEvals();
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  test('every eval scores all eight perturbations, before and after', () => {
    const all = runAllEvals();
    for (const name of EVAL_NAMES) {
      const outcome = all[name];
      expect(Object.keys(outcome.before).sort()).toEqual([...ALL_IDS].sort());
      expect(Object.keys(outcome.after).sort()).toEqual([...ALL_IDS].sort());
    }
  });
});

describe('clean baseline (unperturbed fixtures must score perfectly)', () => {
  test('tool-argument JSON matches itself exactly', () => {
    for (const call of TOOL_CALLS) {
      const json = JSON.stringify(call);
      expect(toolArgExactMatch(json, json)).toBe(true);
    }
  });

  test('every committed assistant output is valid and shape-conformant', () => {
    const outputs = assistantOutputs();
    expect(outputs.length).toBe(5);
    for (const output of outputs) {
      expect(structuredOutputValid(output)).toBe(true);
    }
  });

  test('PII detectors reach full recall on the canonical corpus', () => {
    expect(piiRecallOverCorpus(PII_CORPUS)).toBe(1);
  });

  test('retrieval hit@3 is perfect on clean queries', () => {
    expect(retrievalHitAtKForCorpus(RETRIEVAL_QUERIES, RETRIEVAL_DOCS)).toBe(1);
  });
});

describe('committed null results', () => {
  test('yeh and kaf are null for toolArgMatch with reasons', () => {
    const outcome = runAllEvals().toolArgMatch;
    expect(outcome.before['yeh-arabic-to-persian']).toBeNull();
    expect(outcome.before['kaf-arabic-to-persian']).toBeNull();
    expect(outcome.nulls.filter((n) => n.eval === 'toolArgMatch').length).toBeGreaterThanOrEqual(2);
    for (const n of outcome.nulls) {
      expect(n.reason.length).toBeGreaterThan(0);
    }
  });

  test('zwnj-insert is null for toolArgMatch (no closed compounds in the corpus)', () => {
    const outcome = runAllEvals().toolArgMatch;
    expect(outcome.before['zwnj-insert']).toBeNull();
  });

  test('yeh and kaf are null for piiRecall', () => {
    const outcome = runAllEvals().piiRecall;
    expect(outcome.before['yeh-arabic-to-persian']).toBeNull();
    expect(outcome.before['kaf-arabic-to-persian']).toBeNull();
  });

  test('zwnj-insert is null for retrievalHitAtK (queries already canonical)', () => {
    const outcome = runAllEvals().retrievalHitAtK;
    expect(outcome.before['zwnj-insert']).toBeNull();
  });

  test('every null entry names a known eval and perturbation', () => {
    const all = runAllEvals();
    for (const name of EVAL_NAMES) {
      for (const n of all[name].nulls) {
        expect((EVAL_NAMES as readonly string[]).includes(n.eval)).toBe(true);
        expect(ALL_IDS.includes(n.perturbation)).toBe(true);
      }
    }
  });
});

describe('detectors', () => {
  test('finds phone, national ID, and email with exact values', () => {
    const phone = detectPii('شماره تماس من ۰۹۱۲۳۴۵۶۷۸۹ است');
    expect(phone).toEqual([{ type: 'phone', value: '۰۹۱۲۳۴۵۶۷۸۹' }]);
    const id = detectPii('کد ملی من ۰۰۱۲۳۴۵۶۷۸ است');
    expect(id).toEqual([{ type: 'nationalId', value: '۰۰۱۲۳۴۵۶۷۸' }]);
    const email = detectPii('ایمیل من ali.rezaei@example.com است');
    expect(email).toEqual([{ type: 'email', value: 'ali.rezaei@example.com' }]);
  });

  test('returns nothing for PII-free text', () => {
    expect(detectPii('کاربر گرامی، درخواست شما ثبت شد')).toEqual([]);
  });
});

describe('structuredOutputValid shape enforcement', () => {
  test('rejects unparseable, malformed, and unknown-key outputs', () => {
    expect(structuredOutputValid('این متن جیسون نیست')).toBe(false);
    expect(structuredOutputValid('{"reply":"سلام"}')).toBe(false);
    expect(structuredOutputValid('{"reply":"سلام","sentiment":"خوب"}')).toBe(false);
    expect(structuredOutputValid('{"reply":"سلام","sentiment":"مثبت","extra":1}')).toBe(false);
    expect(structuredOutputValid('{"reply":"","sentiment":"مثبت"}')).toBe(false);
    expect(structuredOutputValid('{"reply":"سلام","sentiment":"مثبت","city":"12تهران"}')).toBe(
      false,
    );
    expect(structuredOutputValid('[]')).toBe(false);
  });

  test('accepts the canonical shape including a Persian city', () => {
    expect(structuredOutputValid('{"reply":"سلام","sentiment":"مثبت"}')).toBe(true);
    expect(structuredOutputValid('{"reply":"سلام","sentiment":"خنثی","city":"تهران"}')).toBe(true);
  });
});

describe('retrieval tokenizer', () => {
  test('keeps ZWNJ inside tokens and drops punctuation', () => {
    expect(tokenizeForRetrieval('می\u200Cخواهم سفارش، را!')).toEqual([
      'می\u200Cخواهم',
      'سفارش',
      'را',
    ]);
  });
});
