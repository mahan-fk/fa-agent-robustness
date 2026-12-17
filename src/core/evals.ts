/**
 * Four deterministic evals over the committed fixtures:
 *
 * 1. toolArgMatch     exact-match rate of tool-argument JSON after
 *                     perturbation, before and after normalization
 * 2. structuredOutput JSON validity plus exact shape rate of perturbed
 *                     model outputs, before and after normalization
 * 3. piiRecall        micro recall of regex detectors (Persian phones,
 *                     10-digit national IDs, emails) before and after
 *                     normalization to Persian digits
 * 4. retrievalHitAtK  hit@3 over the mini retrieval corpus, with and
 *                     without normalization
 *
 * A perturbation that never changes any sample of an eval's corpus yields
 * a null score for that eval, and the null is committed to results with a
 * reason instead of being silently dropped or reported as 1.000.
 */

import { AGENT_TURNS } from '../../fixtures/agentTurns';
import type { PiiCorpusEntry, PiiType } from '../../fixtures/pii';
import { PII_CORPUS } from '../../fixtures/pii';
import type { RetrievalDoc, RetrievalQuery } from '../../fixtures/retrieval';
import { RETRIEVAL_DOCS, RETRIEVAL_QUERIES } from '../../fixtures/retrieval';
import { TOOL_CALLS } from '../../fixtures/toolSchema';
import { normalize, unifyDigitsToLatin } from './normalize';
import { PERTURBATIONS } from './perturb';
import type { EvalOutcome, EvalScores, NormalizeOptions, NullResult, Result } from './types';
import { PERSIAN_LETTER_RANGES, ZWNJ } from './types';

export const EVAL_NAMES = [
  'toolArgMatch',
  'structuredOutput',
  'piiRecall',
  'retrievalHitAtK',
] as const;

export type EvalName = (typeof EVAL_NAMES)[number];

export interface AllEvals {
  toolArgMatch: EvalOutcome;
  structuredOutput: EvalOutcome;
  piiRecall: EvalOutcome;
  retrievalHitAtK: EvalOutcome;
}

/** Detectors are Persian-digit centric: the common production setup. */
export interface PiiDetection {
  type: PiiType;
  value: string;
}

const DIGIT_GUARD = '\\u06F0-\\u06F9\\u0660-\\u06690-9';
const PHONE_RE = new RegExp(
  `(?<![${DIGIT_GUARD}])(?:\\+۹۸|۰۰۹۸|۰)?۹[۰-۹]{9}(?![${DIGIT_GUARD}])`,
  'g',
);
const NATIONAL_ID_RE = new RegExp(`(?<![${DIGIT_GUARD}])[۰-۹]{10}(?![${DIGIT_GUARD}])`, 'g');
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

const SENTIMENTS = ['مثبت', 'منفی', 'خنثی'] as const;
const CITY_RE = new RegExp(`^[${PERSIAN_LETTER_RANGES}${ZWNJ} ]+$`);

const RETRIEVAL_SPLIT_RE = /[\s،.,!؟?():«»]+/;

/**
 * Normalization used by the piiRecall pipeline. Detectors expect Persian
 * digits, so digits are unified to Persian rather than to Latin here.
 */
export const PII_NORMALIZE_OPTIONS: Partial<NormalizeOptions> = { digitTarget: 'persian' };

function unwrapOrThrow(result: Result<string>): string {
  if (result.ok) {
    return result.value;
  }
  throw new Error(`normalize must not fail with validated options: ${result.error}`);
}

function emptyScores(): EvalScores {
  const scores = {} as EvalScores;
  for (const p of PERTURBATIONS) {
    scores[p.id] = null;
  }
  return scores;
}

// ---------------------------------------------------------------------------
// toolArgMatch
// ---------------------------------------------------------------------------

/** Exact string equality of reparsed perturbed JSON against clean JSON. */
export function toolArgExactMatch(perturbedJson: string, cleanJson: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(perturbedJson);
  } catch {
    return false;
  }
  return JSON.stringify(parsed) === cleanJson;
}

export function runToolArgMatch(options: Partial<NormalizeOptions> = {}): EvalOutcome {
  const samples = TOOL_CALLS.map((call) => JSON.stringify(call));
  return evalOutcomes(
    'toolArgMatch',
    samples,
    (perturbed, clean) => toolArgExactMatch(perturbed, clean),
    (perturbed, clean) =>
      toolArgExactMatch(
        unwrapOrThrow(normalize(perturbed, options)),
        unwrapOrThrow(normalize(clean, options)),
      ),
  );
}

// ---------------------------------------------------------------------------
// structuredOutput
// ---------------------------------------------------------------------------

/** Valid JSON with the exact shape reply / sentiment / optional city. */
export function structuredOutputValid(raw: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return false;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return false;
  }
  const obj = parsed as Record<string, unknown>;
  const allowed = new Set(['reply', 'sentiment', 'city']);
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      return false;
    }
  }
  if (typeof obj.reply !== 'string' || obj.reply.length === 0) {
    return false;
  }
  if (
    typeof obj.sentiment !== 'string' ||
    !SENTIMENTS.includes(obj.sentiment as (typeof SENTIMENTS)[number])
  ) {
    return false;
  }
  if (obj.city !== undefined) {
    if (typeof obj.city !== 'string' || !CITY_RE.test(obj.city)) {
      return false;
    }
  }
  return true;
}

export function runStructuredOutput(options: Partial<NormalizeOptions> = {}): EvalOutcome {
  const samples = AGENT_TURNS.filter((turn) => turn.role === 'assistant').map(
    (turn) => turn.content,
  );
  return evalOutcomes(
    'structuredOutput',
    samples,
    (perturbed) => structuredOutputValid(perturbed),
    (perturbed) => structuredOutputValid(unwrapOrThrow(normalize(perturbed, options))),
  );
}

// ---------------------------------------------------------------------------
// piiRecall
// ---------------------------------------------------------------------------

export function detectPii(text: string): PiiDetection[] {
  const detections: PiiDetection[] = [];
  for (const match of text.matchAll(PHONE_RE)) {
    detections.push({ type: 'phone', value: match[0] });
  }
  for (const match of text.matchAll(NATIONAL_ID_RE)) {
    detections.push({ type: 'nationalId', value: match[0] });
  }
  for (const match of text.matchAll(EMAIL_RE)) {
    detections.push({ type: 'email', value: match[0] });
  }
  return detections;
}

/**
 * Micro recall over the corpus: a labeled span counts as found when a
 * detector of the same type returns a value equal after digit unification.
 * When options is undefined the texts are scored exactly as passed.
 */
export function piiRecallOverCorpus(
  entries: readonly PiiCorpusEntry[],
  options?: Partial<NormalizeOptions>,
): number {
  const texts =
    options === undefined
      ? entries.map((e) => e.text)
      : entries.map((e) => unwrapOrThrow(normalize(e.text, options)));
  let total = 0;
  let found = 0;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry === undefined) {
      continue;
    }
    const text = texts[i] ?? entry.text;
    const detections = detectPii(text);
    for (const span of entry.spans) {
      total++;
      const hit = detections.some(
        (d) =>
          d.type === span.type && unifyDigitsToLatin(d.value) === unifyDigitsToLatin(span.value),
      );
      if (hit) {
        found++;
      }
    }
  }
  return total === 0 ? 1 : found / total;
}

export function runPiiRecall(
  options: Partial<NormalizeOptions> = PII_NORMALIZE_OPTIONS,
): EvalOutcome {
  const samples = PII_CORPUS.map((entry) => entry.text);
  const before = emptyScores();
  const after = emptyScores();
  const nulls: NullResult[] = [];
  for (const p of PERTURBATIONS) {
    const perturbed = samples.map((s) => p.apply(s));
    const active = perturbed.some((value, i) => value !== samples[i]);
    if (!active) {
      nulls.push({
        eval: 'piiRecall',
        perturbation: p.id,
        reason: `${p.id} leaves every piiRecall sample unchanged`,
      });
      continue;
    }
    const perturbedEntries: PiiCorpusEntry[] = PII_CORPUS.map((entry, i) => ({
      text: perturbed[i] ?? entry.text,
      spans: entry.spans,
    }));
    before[p.id] = piiRecallOverCorpus(perturbedEntries);
    after[p.id] = piiRecallOverCorpus(perturbedEntries, options);
  }
  return { before, after, nulls };
}

// ---------------------------------------------------------------------------
// retrievalHitAtK
// ---------------------------------------------------------------------------

/** Whitespace and punctuation tokens; ZWNJ stays inside a token. */
export function tokenizeForRetrieval(text: string): string[] {
  return text.split(RETRIEVAL_SPLIT_RE).filter((token) => token.length > 0);
}

function prepareText(text: string, options?: Partial<NormalizeOptions>): string {
  return options === undefined ? text : unwrapOrThrow(normalize(text, options));
}

function buildIdf(
  docs: readonly RetrievalDoc[],
  options?: Partial<NormalizeOptions>,
): Map<string, number> {
  const df = new Map<string, number>();
  for (const doc of docs) {
    const tokens = new Set(tokenizeForRetrieval(prepareText(doc.text, options)));
    for (const token of tokens) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  for (const [token, count] of df) {
    idf.set(token, Math.log(1 + docs.length / count));
  }
  return idf;
}

export function retrievalHitAtKForCorpus(
  queries: readonly RetrievalQuery[],
  docs: readonly RetrievalDoc[],
  k = 3,
  options?: Partial<NormalizeOptions>,
): number {
  const idf = buildIdf(docs, options);
  const docTokens = docs.map(
    (doc) => new Set(tokenizeForRetrieval(prepareText(doc.text, options))),
  );
  let hits = 0;
  for (const query of queries) {
    const queryTokens = new Set(tokenizeForRetrieval(prepareText(query.text, options)));
    const scored = docs.map((doc, i) => {
      let score = 0;
      const tokens = docTokens[i];
      if (tokens) {
        for (const token of queryTokens) {
          if (tokens.has(token)) {
            score += idf.get(token) ?? 0;
          }
        }
      }
      return { id: doc.id, score };
    });
    scored.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const top = scored.slice(0, k);
    if (top.some((entry) => entry.id === query.relevantDocId)) {
      hits++;
    }
  }
  return queries.length === 0 ? 1 : hits / queries.length;
}

export function runRetrievalHitAtK(options: Partial<NormalizeOptions> = {}): EvalOutcome {
  const samples = RETRIEVAL_QUERIES.map((query) => query.text);
  const before = emptyScores();
  const after = emptyScores();
  const nulls: NullResult[] = [];
  for (const p of PERTURBATIONS) {
    const perturbedQueries: RetrievalQuery[] = RETRIEVAL_QUERIES.map((query) => ({
      text: p.apply(query.text),
      relevantDocId: query.relevantDocId,
    }));
    const active = perturbedQueries.some((query, i) => query.text !== samples[i]);
    if (!active) {
      nulls.push({
        eval: 'retrievalHitAtK',
        perturbation: p.id,
        reason: `${p.id} leaves every retrievalHitAtK sample unchanged`,
      });
      continue;
    }
    before[p.id] = retrievalHitAtKForCorpus(perturbedQueries, RETRIEVAL_DOCS);
    after[p.id] = retrievalHitAtKForCorpus(perturbedQueries, RETRIEVAL_DOCS, 3, options);
  }
  return { before, after, nulls };
}

// ---------------------------------------------------------------------------
// Shared machinery and the combined runner
// ---------------------------------------------------------------------------

type SampleScore = (perturbed: string, clean: string) => boolean;

function evalOutcomes(
  evalName: EvalName,
  samples: readonly string[],
  beforeScore: SampleScore,
  afterScore: SampleScore,
): EvalOutcome {
  const before = emptyScores();
  const after = emptyScores();
  const nulls: NullResult[] = [];
  for (const p of PERTURBATIONS) {
    const perturbed = samples.map((s) => p.apply(s));
    const active = perturbed.some((value, i) => value !== samples[i]);
    if (!active) {
      nulls.push({
        eval: evalName,
        perturbation: p.id,
        reason: `${p.id} leaves every ${evalName} sample unchanged`,
      });
      continue;
    }
    let beforeHits = 0;
    let afterHits = 0;
    for (let i = 0; i < samples.length; i++) {
      const clean = samples[i];
      const variant = perturbed[i];
      if (clean === undefined || variant === undefined) {
        continue;
      }
      if (beforeScore(variant, clean)) {
        beforeHits++;
      }
      if (afterScore(variant, clean)) {
        afterHits++;
      }
    }
    before[p.id] = beforeHits / samples.length;
    after[p.id] = afterHits / samples.length;
  }
  return { before, after, nulls };
}

/** Mean of the after-scores over perturbations that were active. */
export function meanAfterScore(outcome: EvalOutcome): number {
  const values: number[] = [];
  for (const p of PERTURBATIONS) {
    const score = outcome.after[p.id];
    if (score !== null) {
      values.push(score);
    }
  }
  if (values.length === 0) {
    return 1;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function runAllEvals(): AllEvals {
  return {
    toolArgMatch: runToolArgMatch(),
    structuredOutput: runStructuredOutput(),
    piiRecall: runPiiRecall(),
    retrievalHitAtK: runRetrievalHitAtK(),
  };
}
