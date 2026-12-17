/**
 * bench.ts: computes every published number from the committed fixtures
 * and writes bench/results/results.json and results.csv. The printed
 * markdown tables are the exact tables embedded in README.md.
 *
 * Determinism: no timestamps, no randomness, no environment data beyond
 * bunVersion and platform. Running bench twice yields byte-identical
 * output on the same toolchain.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CorpusName } from '../src/core/corpora';
import { CORPUS_NAMES, corpusText } from '../src/core/corpora';
import type { AllEvals } from '../src/core/evals';
import {
  meanAfterScore,
  runAllEvals,
  runPiiRecall,
  runRetrievalHitAtK,
  runStructuredOutput,
  runToolArgMatch,
} from '../src/core/evals';
import { NO_NORMALIZE_OPTIONS } from '../src/core/normalize';
import { PERTURBATIONS } from '../src/core/perturb';
import type { TokenizerName } from '../src/core/tokentax';
import { TOKENIZER_NAMES, tokenTax } from '../src/core/tokentax';
import type { EvalOutcome, NormalizeOptions, PerturbationId } from '../src/core/types';

export type AblationRule =
  'mapArabicChars' | 'unifyDigits' | 'stripBidi' | 'collapseTatweel' | 'zwnjCanonical';

export interface AblationScores {
  toolArgMatch: number;
  structuredOutput: number;
  piiRecall: number;
  retrievalHitAtK: number;
}

export interface BenchResults {
  env: { bunVersion: string; platform: string };
  tokenTax: Record<TokenizerName, Record<CorpusName, Record<PerturbationId, number>>>;
  tokenTaxMedian: Record<TokenizerName, Record<PerturbationId, number>>;
  tokenTaxOverallMedian: Record<TokenizerName, number>;
  evals: AllEvals;
  ablation: Record<AblationRule, AblationScores>;
}

const ABLATION_RULES: readonly AblationRule[] = [
  'mapArabicChars',
  'unifyDigits',
  'stripBidi',
  'collapseTatweel',
  'zwnjCanonical',
];

function median(values: number[]): number {
  if (values.length === 0) {
    return 1;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? 1;
  }
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function buildTokenTax(): BenchResults['tokenTax'] {
  const table = {} as BenchResults['tokenTax'];
  for (const tokenizerName of TOKENIZER_NAMES) {
    table[tokenizerName] = {} as Record<CorpusName, Record<PerturbationId, number>>;
    for (const corpus of CORPUS_NAMES) {
      const clean = corpusText(corpus);
      const row = {} as Record<PerturbationId, number>;
      for (const p of PERTURBATIONS) {
        row[p.id] = tokenTax(clean, p.apply(clean), tokenizerName);
      }
      table[tokenizerName][corpus] = row;
    }
  }
  return table;
}

function buildMedians(tokenTax: BenchResults['tokenTax']): {
  perPerturbation: Record<TokenizerName, Record<PerturbationId, number>>;
  overall: Record<TokenizerName, number>;
} {
  const perPerturbation = {} as Record<TokenizerName, Record<PerturbationId, number>>;
  const overall = {} as Record<TokenizerName, number>;
  for (const tokenizerName of TOKENIZER_NAMES) {
    const perPerturbationRow = {} as Record<PerturbationId, number>;
    const all: number[] = [];
    for (const p of PERTURBATIONS) {
      const values: number[] = [];
      for (const corpus of CORPUS_NAMES) {
        const value = tokenTax[tokenizerName][corpus][p.id];
        values.push(value);
        all.push(value);
      }
      perPerturbationRow[p.id] = median(values);
    }
    perPerturbation[tokenizerName] = perPerturbationRow;
    overall[tokenizerName] = median(all);
  }
  return { perPerturbation, overall };
}

function buildAblation(): BenchResults['ablation'] {
  const ablation = {} as BenchResults['ablation'];
  for (const rule of ABLATION_RULES) {
    const singleRule: NormalizeOptions = { ...NO_NORMALIZE_OPTIONS, [rule]: true };
    const piiOptions: NormalizeOptions =
      rule === 'unifyDigits' ? { ...singleRule, digitTarget: 'persian' } : singleRule;
    ablation[rule] = {
      toolArgMatch: meanAfterScore(runToolArgMatch(singleRule)),
      structuredOutput: meanAfterScore(runStructuredOutput(singleRule)),
      piiRecall: meanAfterScore(runPiiRecall(piiOptions)),
      retrievalHitAtK: meanAfterScore(runRetrievalHitAtK(singleRule)),
    };
  }
  return ablation;
}

export function buildResults(): BenchResults {
  const tokenTax = buildTokenTax();
  const { perPerturbation, overall } = buildMedians(tokenTax);
  return {
    env: { bunVersion: Bun.version, platform: process.platform },
    tokenTax,
    tokenTaxMedian: perPerturbation,
    tokenTaxOverallMedian: overall,
    evals: runAllEvals(),
    ablation: buildAblation(),
  };
}

function cell(score: number | null): string {
  return score === null ? 'null' : score.toFixed(3);
}

function tokenTaxMarkdown(results: BenchResults): string {
  const header =
    '| perturbation | o200k/text | o200k/schema | o200k/turns | cl100k/text | cl100k/schema | cl100k/turns | o200k/median | cl100k/median |';
  const separator = `| ${Array.from({ length: 9 }, () => '---').join(' | ')} |`;
  const rows = PERTURBATIONS.map((p) => {
    const cells: string[] = [
      p.id,
      ...TOKENIZER_NAMES.flatMap((tokenizerName) =>
        CORPUS_NAMES.map((corpus) => results.tokenTax[tokenizerName][corpus][p.id].toFixed(3)),
      ),
      ...TOKENIZER_NAMES.map((tokenizerName) =>
        results.tokenTaxMedian[tokenizerName][p.id].toFixed(3),
      ),
    ];
    return `| ${cells.join(' | ')} |`;
  });
  return [header, separator, ...rows].join('\n');
}

function evalsMarkdown(results: BenchResults): string {
  const header =
    '| perturbation | toolArg before | toolArg after | structured before | structured after | pii before | pii after | hit@3 before | hit@3 after |';
  const separator = `| ${Array.from({ length: 9 }, () => '---').join(' | ')} |`;
  const outcomes: EvalOutcome[] = [
    results.evals.toolArgMatch,
    results.evals.structuredOutput,
    results.evals.piiRecall,
    results.evals.retrievalHitAtK,
  ];
  const rows = PERTURBATIONS.map((p) => {
    const cells: string[] = [p.id];
    for (const outcome of outcomes) {
      cells.push(cell(outcome.before[p.id]));
      cells.push(cell(outcome.after[p.id]));
    }
    return `| ${cells.join(' | ')} |`;
  });
  return [header, separator, ...rows].join('\n');
}

function ablationMarkdown(results: BenchResults): string {
  const header = '| rule | toolArgMatch | structuredOutput | piiRecall | retrievalHitAtK |';
  const separator = '| --- | --- | --- | --- | --- |';
  const rows = ABLATION_RULES.map((rule) => {
    const scores = results.ablation[rule];
    if (!scores) {
      throw new Error(`missing ablation row: ${rule}`);
    }
    return `| ${[
      rule,
      scores.toolArgMatch.toFixed(3),
      scores.structuredOutput.toFixed(3),
      scores.piiRecall.toFixed(3),
      scores.retrievalHitAtK.toFixed(3),
    ].join(' | ')} |`;
  });
  return [header, separator, ...rows].join('\n');
}

function resultsCsv(results: BenchResults): string {
  const header = [
    'perturbation',
    ...TOKENIZER_NAMES.flatMap((tokenizerName) => [
      `${tokenizerName}_text`,
      `${tokenizerName}_schema`,
      `${tokenizerName}_agentTurns`,
      `${tokenizerName}_median`,
    ]),
    'toolArgMatch_before',
    'toolArgMatch_after',
    'structuredOutput_before',
    'structuredOutput_after',
    'piiRecall_before',
    'piiRecall_after',
    'retrievalHitAtK_before',
    'retrievalHitAtK_after',
  ];
  const rows = PERTURBATIONS.map((p) => {
    const cells: string[] = [
      p.id,
      ...TOKENIZER_NAMES.flatMap((tokenizerName) => [
        results.tokenTax[tokenizerName].text[p.id].toFixed(6),
        results.tokenTax[tokenizerName].schema[p.id].toFixed(6),
        results.tokenTax[tokenizerName].agentTurns[p.id].toFixed(6),
        results.tokenTaxMedian[tokenizerName][p.id].toFixed(6),
      ]),
      cell(results.evals.toolArgMatch.before[p.id]),
      cell(results.evals.toolArgMatch.after[p.id]),
      cell(results.evals.structuredOutput.before[p.id]),
      cell(results.evals.structuredOutput.after[p.id]),
      cell(results.evals.piiRecall.before[p.id]),
      cell(results.evals.piiRecall.after[p.id]),
      cell(results.evals.retrievalHitAtK.before[p.id]),
      cell(results.evals.retrievalHitAtK.after[p.id]),
    ];
    return cells.join(',');
  });
  return `${[header.join(','), ...rows].join('\n')}\n`;
}

function main(): void {
  const results = buildResults();
  const outDir = join(import.meta.dir, 'results');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);
  writeFileSync(join(outDir, 'results.csv'), resultsCsv(results));

  console.log(
    `Persian script variation benchmark (bun ${results.env.bunVersion} on ${results.env.platform})`,
  );
  console.log();
  console.log('## Token tax (tokens(perturbed) / tokens(clean))');
  console.log();
  console.log(tokenTaxMarkdown(results));
  console.log();
  console.log('## Evals (rate, before and after normalize)');
  console.log();
  console.log(evalsMarkdown(results));
  console.log();
  console.log('## Ablation (mean after-score with a single rule enabled)');
  console.log();
  console.log(ablationMarkdown(results));
  console.log();
  console.log('wrote bench/results/results.json and bench/results/results.csv');
}

if (import.meta.main) {
  main();
}
