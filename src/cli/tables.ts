/**
 * Pure table builders for the CLI. Bench and tests import these directly,
 * and the CLI prints them, so the printed tables and the committed bench
 * numbers are guaranteed to come from the same code path.
 */

import { CORPUS_NAMES, corpusText } from '../core/corpora';
import type { AllEvals } from '../core/evals';
import { EVAL_NAMES, runAllEvals } from '../core/evals';
import { PERTURBATIONS } from '../core/perturb';
import { TOKENIZER_NAMES, tokenTax } from '../core/tokentax';

export function formatCell(score: number | null): string {
  return score === null ? 'null' : score.toFixed(3);
}

function formatTable(headers: string[], rows: string[][]): string {
  const widths = headers.map((header, i) =>
    Math.max(header.length, ...rows.map((row) => (row[i] ?? '').length)),
  );
  const render = (cells: string[]) =>
    cells
      .map((cell, i) => cell.padEnd(widths[i] ?? 0))
      .join('  ')
      .trimEnd();
  return [render(headers), ...rows.map(render)].join('\n');
}

export function taxTable(): string {
  const headers = [
    'perturbation',
    'o200k/text',
    'o200k/schema',
    'o200k/turns',
    'cl100k/text',
    'cl100k/schema',
    'cl100k/turns',
  ];
  const rows = PERTURBATIONS.map((p) => {
    const cells: string[] = [p.id];
    for (const tokenizerName of TOKENIZER_NAMES) {
      for (const corpus of CORPUS_NAMES) {
        const clean = corpusText(corpus);
        cells.push(tokenTax(clean, p.apply(clean), tokenizerName).toFixed(3));
      }
    }
    return cells;
  });
  return formatTable(headers, rows);
}

export function evalsTable(): string {
  const all: AllEvals = runAllEvals();
  const headers = [
    'perturbation',
    'toolArg before',
    'toolArg after',
    'structured before',
    'structured after',
    'pii before',
    'pii after',
    'hit@3 before',
    'hit@3 after',
  ];
  const rows = PERTURBATIONS.map((p) => [
    p.id,
    formatCell(all.toolArgMatch.before[p.id]),
    formatCell(all.toolArgMatch.after[p.id]),
    formatCell(all.structuredOutput.before[p.id]),
    formatCell(all.structuredOutput.after[p.id]),
    formatCell(all.piiRecall.before[p.id]),
    formatCell(all.piiRecall.after[p.id]),
    formatCell(all.retrievalHitAtK.before[p.id]),
    formatCell(all.retrievalHitAtK.after[p.id]),
  ]);
  const nulls = EVAL_NAMES.flatMap((name) => all[name].nulls);
  const table = formatTable(headers, rows);
  if (nulls.length === 0) {
    return table;
  }
  const nullLines = nulls.map((n) => `- ${n.eval}/${n.perturbation}: ${n.reason}`);
  return `${table}\n\nNull results:\n${nullLines.join('\n')}`;
}
