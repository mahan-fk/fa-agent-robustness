/**
 * chart.ts: renders bench/results/chart.svg (760x520) from the committed
 * bench results. Zero dependencies, fully deterministic, and every text
 * node is XML-escaped. Panel 1 is the token-tax chart (per perturbation,
 * per tokenizer, sentence corpus); panel 2 shows per-task degradation
 * before and after normalization.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PERTURBATIONS } from '../src/core/perturb';
import type { EvalOutcome, PerturbationId } from '../src/core/types';
import type { BenchResults } from './bench';

const SHORT_IDS: Record<PerturbationId, string> = {
  'zwnj-remove': 'zwnj-rem',
  'zwnj-insert': 'zwnj-ins',
  'yeh-arabic-to-persian': 'yeh',
  'kaf-arabic-to-persian': 'kaf',
  'digits-persian-to-arabic-indic': 'dig-fa-ar',
  'digits-to-latin': 'dig-lat',
  'bidi-insert': 'bidi',
  'tatweel-insert': 'tatweel',
};

const O200K_COLOR = '#2563eb';
const CL100K_COLOR = '#dc2626';
const BEFORE_COLOR = '#94a3b8';
const AFTER_COLOR = '#059669';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function text(
  x: number,
  y: number,
  content: string,
  fontSize: number,
  fill: string,
  options?: { anchor?: string; bold?: boolean },
): string {
  const anchor = options?.anchor ?? 'start';
  const weight = options?.bold ? ' font-weight="bold"' : '';
  return `<text x="${x}" y="${y}" font-family="sans-serif" font-size="${fontSize}" fill="${fill}" text-anchor="${anchor}"${weight}>${escapeXml(content)}</text>`;
}

function rect(x: number, y: number, width: number, height: number, fill: string): string {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" rx="1" />`;
}

function line(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  stroke: string,
  dash?: string,
): string {
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="1"${dashAttr} />`;
}

function meanActive(scores: Record<PerturbationId, number | null>): number {
  const values = PERTURBATIONS.map((p) => scores[p.id]).filter((v): v is number => v !== null);
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function niceCeil(value: number, step: number): number {
  return Math.ceil(value / step) * step;
}

function panel1(results: BenchResults): string {
  const left = 64;
  const right = 748;
  const top = 84;
  const bottom = 244;
  const maxTax = Math.max(
    ...PERTURBATIONS.flatMap((p) => [
      results.tokenTax.o200k_base.text[p.id],
      results.tokenTax.cl100k_base.text[p.id],
    ]),
  );
  const yMax = Math.max(1.25, niceCeil(maxTax, 0.25));
  const yOf = (value: number): number => bottom - (value / yMax) * (bottom - top);

  const parts: string[] = [];
  parts.push(
    text(left, 64, 'Token tax by perturbation and tokenizer (sentence corpus)', 12, '#0f172a', {
      bold: true,
    }),
  );
  for (let i = 0; i <= 4; i++) {
    const value = (yMax * i) / 4;
    const y = yOf(value);
    parts.push(line(left, y, right, y, '#e2e8f0'));
    parts.push(text(left - 8, y + 3, value.toFixed(2), 9, '#64748b', { anchor: 'end' }));
  }
  const baseline = yOf(1);
  parts.push(line(left, baseline, right, baseline, '#94a3b8', '4 3'));
  parts.push(text(right, baseline - 4, 'baseline 1.00', 8, '#64748b', { anchor: 'end' }));

  const groupWidth = (right - left) / PERTURBATIONS.length;
  const barWidth = 26;
  PERTURBATIONS.forEach((p, i) => {
    const center = left + groupWidth * (i + 0.5);
    const o200k = results.tokenTax.o200k_base.text[p.id];
    const cl100k = results.tokenTax.cl100k_base.text[p.id];
    const oHeight = Math.max(1, (o200k / yMax) * (bottom - top));
    const cHeight = Math.max(1, (cl100k / yMax) * (bottom - top));
    const oX = center - 29;
    const cX = center + 3;
    parts.push(rect(oX, bottom - oHeight, barWidth, oHeight, O200K_COLOR));
    parts.push(rect(cX, bottom - cHeight, barWidth, cHeight, CL100K_COLOR));
    parts.push(
      text(oX + barWidth / 2, bottom - oHeight - 3, o200k.toFixed(2), 8, O200K_COLOR, {
        anchor: 'middle',
      }),
    );
    parts.push(
      text(cX + barWidth / 2, bottom - cHeight - 3, cl100k.toFixed(2), 8, CL100K_COLOR, {
        anchor: 'middle',
      }),
    );
    parts.push(text(center, bottom + 14, SHORT_IDS[p.id], 9, '#334155', { anchor: 'middle' }));
  });

  parts.push(rect(left, 262, 10, 10, O200K_COLOR));
  parts.push(text(left + 14, 271, 'o200k_base', 9, '#334155'));
  parts.push(rect(left + 100, 262, 10, 10, CL100K_COLOR));
  parts.push(text(left + 114, 271, 'cl100k_base', 9, '#334155'));
  return parts.join('\n');
}

function panel2(results: BenchResults): string {
  const left = 64;
  const right = 748;
  const top = 326;
  const bottom = 486;
  const yOf = (value: number): number => bottom - value * (bottom - top);
  const tasks: Array<{ label: string; outcome: EvalOutcome }> = [
    { label: 'toolArg', outcome: results.evals.toolArgMatch },
    { label: 'structured', outcome: results.evals.structuredOutput },
    { label: 'pii', outcome: results.evals.piiRecall },
    { label: 'hit@3', outcome: results.evals.retrievalHitAtK },
  ];

  const parts: string[] = [];
  parts.push(
    text(
      left,
      306,
      'Task degradation before and after normalize (mean over active perturbations)',
      12,
      '#0f172a',
      {
        bold: true,
      },
    ),
  );
  for (let i = 0; i <= 4; i++) {
    const value = i / 4;
    const y = yOf(value);
    parts.push(line(left, y, right, y, '#e2e8f0'));
    parts.push(text(left - 8, y + 3, value.toFixed(2), 9, '#64748b', { anchor: 'end' }));
  }
  parts.push(text(left - 8, bottom + 3, '0.00', 9, '#64748b', { anchor: 'end' }));

  const groupWidth = (right - left) / tasks.length;
  const barWidth = 30;
  tasks.forEach((task, i) => {
    const center = left + groupWidth * (i + 0.5);
    const before = meanActive(task.outcome.before);
    const after = meanActive(task.outcome.after);
    const bHeight = Math.max(1, before * (bottom - top));
    const aHeight = Math.max(1, after * (bottom - top));
    const bX = center - 34;
    const aX = center + 4;
    parts.push(rect(bX, bottom - bHeight, barWidth, bHeight, BEFORE_COLOR));
    parts.push(rect(aX, bottom - aHeight, barWidth, aHeight, AFTER_COLOR));
    parts.push(
      text(bX + barWidth / 2, bottom - bHeight - 3, before.toFixed(2), 8, '#475569', {
        anchor: 'middle',
      }),
    );
    parts.push(
      text(aX + barWidth / 2, bottom - aHeight - 3, after.toFixed(2), 8, AFTER_COLOR, {
        anchor: 'middle',
      }),
    );
    parts.push(text(center, bottom + 14, task.label, 9, '#334155', { anchor: 'middle' }));
  });

  parts.push(rect(left, 506, 10, 10, BEFORE_COLOR));
  parts.push(text(left + 14, 515, 'before normalize', 9, '#334155'));
  parts.push(rect(left + 120, 506, 10, 10, AFTER_COLOR));
  parts.push(text(left + 134, 515, 'after normalize', 9, '#334155'));
  return parts.join('\n');
}

export function buildChart(results: BenchResults): string {
  const parts: string[] = [];
  parts.push(
    '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="520" viewBox="0 0 760 520">',
  );
  parts.push(rect(0, 0, 760, 520, '#ffffff'));
  parts.push(
    text(380, 24, 'Persian script variation: token tax and task degradation', 15, '#0f172a', {
      anchor: 'middle',
      bold: true,
    }),
  );
  parts.push(
    text(
      380,
      40,
      'tax = tokens(perturbed) / tokens(clean); every number from bun run bench over committed fixtures',
      10,
      '#64748b',
      { anchor: 'middle' },
    ),
  );
  parts.push(panel1(results));
  parts.push(panel2(results));
  parts.push('</svg>');
  return `${parts.join('\n')}\n`;
}

function main(): void {
  const resultsPath = join(import.meta.dir, 'results', 'results.json');
  const results = JSON.parse(readFileSync(resultsPath, 'utf8')) as BenchResults;
  const chartPath = join(import.meta.dir, 'results', 'chart.svg');
  writeFileSync(chartPath, buildChart(results));
  console.log('wrote bench/results/chart.svg');
}

if (import.meta.main) {
  main();
}
