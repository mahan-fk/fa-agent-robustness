/**
 * Release gate. Self-contained: only node:fs, node:path, node:child_process.
 * Runs every check, prints [PASS] or [FAIL] per check, and exits 0 only
 * when everything is green.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = join(import.meta.dir, '..');
const RESULTS_JSON = join(ROOT, 'bench/results/results.json');
const CHART_SVG = join(ROOT, 'bench/results/chart.svg');

const PERTURBATION_IDS = [
  'zwnj-remove',
  'zwnj-insert',
  'yeh-arabic-to-persian',
  'kaf-arabic-to-persian',
  'digits-persian-to-arabic-indic',
  'digits-to-latin',
  'bidi-insert',
  'tatweel-insert',
];

const TOKENIZERS = ['o200k_base', 'cl100k_base'];
const CORPORA = ['text', 'schema', 'agentTurns'];
const TEST_FLOOR = 60;
const COVERAGE_FLOOR = 85;

/**
 * Honest coverage exemptions: files that are exercised but not through
 * imports the coverage profiler can see.
 */
const COVERAGE_EXEMPT = new Set(['src/cli/index.ts']);

const failures: string[] = [];

function report(name: string, ok: boolean, detail = ''): void {
  const suffix = detail ? `: ${detail}` : '';
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${suffix}`);
  if (!ok) {
    failures.push(name);
  }
}

function run(
  cmd: string,
  args: string[],
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function walk(dir: string, skip: Set<string>): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const rel = relative(ROOT, full).split(sep).join('/');
    if (skip.has(rel) || entry === '.git' || entry === 'node_modules') {
      continue;
    }
    if (statSync(full).isDirectory()) {
      out.push(...walk(full, skip));
    } else {
      out.push(full);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Hygiene scan
// ---------------------------------------------------------------------------

function checkHygiene(): void {
  // Built by concatenation so this file never contains the literal markers.
  const markerRe = new RegExp(
    ['TO' + 'DO', 'FIX' + 'ME', 'XXX', 'PLACE' + 'HOLDER', '待' + '补充'].join('|'),
  );
  const extensions = new Set([
    '.ts',
    '.js',
    '.json',
    '.jsonl',
    '.md',
    '.yml',
    '.yaml',
    '.txt',
    '.csv',
    '.svg',
  ]);
  const skip = new Set(['scripts/gate.ts', 'coverage', 'bench/results', 'bun.lock']);
  const hits: string[] = [];
  for (const file of walk(ROOT, skip)) {
    if (!extensions.has(file.slice(file.lastIndexOf('.')))) {
      continue;
    }
    const content = readFileSync(file, 'utf8');
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (markerRe.test(lines[i] ?? '')) {
        hits.push(`${relative(ROOT, file)}:${i + 1}`);
      }
    }
  }
  report(
    'hygiene scan (unfinished-work markers)',
    hits.length === 0,
    hits.length === 0 ? '' : hits.join(', '),
  );
}

// ---------------------------------------------------------------------------
// 2-3. Lint and types
// ---------------------------------------------------------------------------

function checkBiome(): void {
  const result = run('bunx', ['biome', 'check', '.']);
  const ok = result.status === 0;
  report('biome check', ok, ok ? '' : tail(result.stdout + result.stderr));
}

function checkTsc(): void {
  const result = run('bunx', ['tsc', '--noEmit']);
  const ok = result.status === 0;
  report('tsc --noEmit', ok, ok ? '' : tail(result.stdout + result.stderr));
}

function tail(output: string): string {
  const lines = output.trim().split('\n');
  return lines.slice(-8).join(' | ');
}

// ---------------------------------------------------------------------------
// 4. Test suite with floor
// ---------------------------------------------------------------------------

function lastCount(output: string, label: string): number {
  const matches = [...output.matchAll(new RegExp(`(\\d+) ${label}`, 'g'))];
  return matches.length === 0 ? -1 : Number(matches[matches.length - 1]?.[1]);
}

function checkTests(): void {
  const result = run('bun', ['test']);
  const output = result.stdout + result.stderr;
  const pass = lastCount(output, 'pass');
  const fail = lastCount(output, 'fail');
  if (pass < 0) {
    report('bun test floor (60)', false, 'could not parse pass count');
    return;
  }
  const ok = result.status === 0 && fail === 0 && pass >= TEST_FLOOR;
  report('bun test floor (60)', ok, `${pass} pass, ${fail} fail (floor ${TEST_FLOOR})`);
}

// ---------------------------------------------------------------------------
// 5. Property suites
// ---------------------------------------------------------------------------

function checkPropertySuites(): void {
  const result = run('bun', ['test', 'test/unit/normalize.test.ts', '-t', 'property:']);
  const output = result.stdout + result.stderr;
  const pass = lastCount(output, 'pass');
  const fail = lastCount(output, 'fail');
  const ranProperties = pass >= 2;
  const ok = result.status === 0 && fail === 0 && ranProperties;
  report('property suites (idempotence, no-digit-loss)', ok, `${pass} pass, ${fail} fail`);
}

// ---------------------------------------------------------------------------
// 6. Coverage
// ---------------------------------------------------------------------------

interface CoverageTotals {
  linesCovered: number;
  linesTotal: number;
  funcsCovered: number;
  funcsTotal: number;
  missingFiles: string[];
}

function parseIstanbul(json: unknown, universe: string[]): CoverageTotals | null {
  if (typeof json !== 'object' || json === null) {
    return null;
  }
  const reports = json as Record<string, unknown>;
  const totals: CoverageTotals = {
    linesCovered: 0,
    linesTotal: 0,
    funcsCovered: 0,
    funcsTotal: 0,
    missingFiles: [],
  };
  const seen = new Set<string>();
  for (const absPath of Object.keys(reports)) {
    const rel = relative(ROOT, absPath).split(sep).join('/');
    if (!universe.includes(rel) || COVERAGE_EXEMPT.has(rel)) {
      continue;
    }
    seen.add(rel);
    const reportEntry = reports[absPath] as {
      statementMap: Record<string, { start: { line: number } }>;
      s: Record<string, number>;
      f: Record<string, number>;
    };
    const allLines = new Set<number>();
    const coveredLines = new Set<number>();
    for (const key of Object.keys(reportEntry.s)) {
      const line = reportEntry.statementMap[key]?.start.line;
      if (line === undefined) {
        continue;
      }
      allLines.add(line);
      if ((reportEntry.s[key] ?? 0) > 0) {
        coveredLines.add(line);
      }
    }
    totals.linesTotal += allLines.size;
    totals.linesCovered += coveredLines.size;
    for (const value of Object.values(reportEntry.f)) {
      totals.funcsTotal += 1;
      if (value > 0) {
        totals.funcsCovered += 1;
      }
    }
  }
  totals.missingFiles = universe.filter((rel) => !seen.has(rel) && !COVERAGE_EXEMPT.has(rel));
  return totals;
}

function parseLcov(content: string, universe: string[]): CoverageTotals {
  const perFile = new Map<
    string,
    { lines: Set<number>; covered: Set<number>; fnHit: number; fnTotal: number }
  >();
  let current = '';
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('SF:')) {
      current = relative(ROOT, line.slice(3)).split(sep).join('/');
      perFile.set(current, { lines: new Set(), covered: new Set(), fnHit: 0, fnTotal: 0 });
      continue;
    }
    const entry = perFile.get(current);
    if (!entry) {
      continue;
    }
    if (line.startsWith('DA:')) {
      const [lineNo, count] = line.slice(3).split(',');
      const lineNum = Number(lineNo);
      entry.lines.add(lineNum);
      if (Number(count) > 0) {
        entry.covered.add(lineNum);
      }
    } else if (line.startsWith('FNF:')) {
      entry.fnTotal = Number(line.slice(4));
    } else if (line.startsWith('FNH:')) {
      entry.fnHit = Number(line.slice(4));
    } else if (line.startsWith('FNDA:')) {
      entry.fnTotal += 1;
      if (Number(line.slice(5)) > 0) {
        entry.fnHit += 1;
      }
    }
  }
  const totals: CoverageTotals = {
    linesCovered: 0,
    linesTotal: 0,
    funcsCovered: 0,
    funcsTotal: 0,
    missingFiles: [],
  };
  const seen = new Set<string>();
  for (const rel of universe) {
    if (COVERAGE_EXEMPT.has(rel)) {
      continue;
    }
    const entry = perFile.get(rel);
    if (!entry) {
      continue;
    }
    seen.add(rel);
    totals.linesTotal += entry.lines.size;
    totals.linesCovered += entry.covered.size;
    totals.funcsTotal += entry.fnTotal;
    totals.funcsCovered += entry.fnHit;
  }
  totals.missingFiles = universe.filter((rel) => !seen.has(rel) && !COVERAGE_EXEMPT.has(rel));
  return totals;
}

function checkCoverage(): void {
  const jsonPath = join(ROOT, 'coverage', 'coverage-final.json');
  const lcovPath = join(ROOT, 'coverage', 'lcov.info');
  const universe = walk(join(ROOT, 'src'), new Set())
    .filter((file) => file.endsWith('.ts'))
    .map((file) => relative(ROOT, file).split(sep).join('/'));
  if (universe.length === 0) {
    report('coverage (85% lines + funcs)', false, 'no source files found under src/');
    return;
  }

  let totals: CoverageTotals | null = null;
  let detail = '';
  // An istanbul-style artifact wins if present; otherwise Bun's lcov output.
  if (existsSync(jsonPath)) {
    totals = parseIstanbul(JSON.parse(readFileSync(jsonPath, 'utf8')), universe);
  }
  if (!totals) {
    const lcovRun = run('bun', ['test', '--coverage', '--coverage-reporter=lcov']);
    if (lcovRun.status === 0 && existsSync(lcovPath)) {
      totals = parseLcov(readFileSync(lcovPath, 'utf8'), universe);
    }
  }
  if (!totals) {
    report('coverage (85% lines + funcs)', false, 'no coverage artifact was produced');
    return;
  }
  if (totals.missingFiles.length > 0) {
    report(
      'coverage (85% lines + funcs)',
      false,
      `never loaded by tests: ${totals.missingFiles.join(', ')}`,
    );
    return;
  }
  const linesPct = totals.linesTotal === 0 ? 100 : (100 * totals.linesCovered) / totals.linesTotal;
  const funcsPct = totals.funcsTotal === 0 ? 100 : (100 * totals.funcsCovered) / totals.funcsTotal;
  detail = `lines ${linesPct.toFixed(1)}%, funcs ${funcsPct.toFixed(1)}%, exempt: ${[...COVERAGE_EXEMPT].join(', ')}`;
  report(
    'coverage (85% lines + funcs)',
    linesPct >= COVERAGE_FLOOR && funcsPct >= COVERAGE_FLOOR,
    detail,
  );
}

// ---------------------------------------------------------------------------
// 7. Bench reproducibility
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;

function strictDeepEqual(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((value, i) => strictDeepEqual(value, b[i]));
  }
  const aKeys = Object.keys(a as Json).sort();
  const bKeys = Object.keys(b as Json).sort();
  if (aKeys.length !== bKeys.length || aKeys.some((key, i) => key !== bKeys[i])) {
    return false;
  }
  return aKeys.every((key) => strictDeepEqual((a as Json)[key], (b as Json)[key]));
}

function payloadOf(results: Json): Json {
  const copy: Json = { ...results };
  delete copy.env;
  return copy;
}

function envShapeOk(results: Json): boolean {
  const env = results.env;
  if (typeof env !== 'object' || env === null) {
    return false;
  }
  const keys = Object.keys(env as Json).sort();
  if (keys.length !== 2 || keys[0] !== 'bunVersion' || keys[1] !== 'platform') {
    return false;
  }
  return Object.values(env as Json).every((value) => typeof value === 'string' && value.length > 0);
}

function checkReproducibility(): { results: Json | null } {
  if (!existsSync(RESULTS_JSON)) {
    report('bench reproducibility', false, 'bench/results/results.json is not committed');
    return { results: null };
  }
  const committed = JSON.parse(readFileSync(RESULTS_JSON, 'utf8')) as Json;
  const benchRun = run('bun', ['run', 'bench']);
  const first = JSON.parse(readFileSync(RESULTS_JSON, 'utf8')) as Json;
  const secondRun = run('bun', ['run', 'bench']);
  const second = JSON.parse(readFileSync(RESULTS_JSON, 'utf8')) as Json;
  const ok =
    benchRun.status === 0 &&
    secondRun.status === 0 &&
    strictDeepEqual(payloadOf(committed), payloadOf(first)) &&
    strictDeepEqual(payloadOf(first), payloadOf(second)) &&
    envShapeOk(committed) &&
    envShapeOk(second);
  report(
    'bench reproducibility (payload deep-equal, env keys only)',
    ok,
    ok ? 'two re-runs identical to committed results' : 'bench output drifted between runs',
  );
  return { results: second };
}

// ---------------------------------------------------------------------------
// 8. README tables match bench results
// ---------------------------------------------------------------------------

interface MarkdownTable {
  header: string[];
  rows: string[][];
}

function readTables(markdown: string): MarkdownTable[] {
  const tables: MarkdownTable[] = [];
  let current: MarkdownTable | null = null;
  for (const rawLine of markdown.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('|')) {
      const cells = line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim());
      const isSeparator = cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
      if (isSeparator) {
        continue;
      }
      if (current === null) {
        current = { header: cells, rows: [] };
      } else {
        current.rows.push(cells);
      }
    } else {
      if (current !== null) {
        tables.push(current);
        current = null;
      }
    }
  }
  if (current !== null) {
    tables.push(current);
  }
  return tables;
}

function expectedTaxCells(results: Json): Map<string, string[]> {
  const tokenTax = results.tokenTax as Record<string, Record<string, Record<string, number>>>;
  const median = results.tokenTaxMedian as Record<string, Record<string, number>>;
  const map = new Map<string, string[]>();
  for (const id of PERTURBATION_IDS) {
    const cells: string[] = [];
    for (const tokenizerName of TOKENIZERS) {
      for (const corpus of CORPORA) {
        cells.push((tokenTax[tokenizerName]?.[corpus]?.[id] ?? Number.NaN).toFixed(3));
      }
    }
    for (const tokenizerName of TOKENIZERS) {
      cells.push((median[tokenizerName]?.[id] ?? Number.NaN).toFixed(3));
    }
    map.set(id, cells);
  }
  return map;
}

function expectedEvalCells(results: Json): Map<string, string[]> {
  const evals = results.evals as Record<
    string,
    { before: Record<string, number | null>; after: Record<string, number | null> }
  >;
  const columns: Array<[string, 'before' | 'after']> = [
    ['toolArgMatch', 'before'],
    ['toolArgMatch', 'after'],
    ['structuredOutput', 'before'],
    ['structuredOutput', 'after'],
    ['piiRecall', 'before'],
    ['piiRecall', 'after'],
    ['retrievalHitAtK', 'before'],
    ['retrievalHitAtK', 'after'],
  ];
  const map = new Map<string, string[]>();
  for (const id of PERTURBATION_IDS) {
    map.set(
      id,
      columns.map(([evalName, phase]) => {
        const value = evals[evalName]?.[phase]?.[id];
        return value === null || value === undefined ? 'null' : value.toFixed(3);
      }),
    );
  }
  return map;
}

function checkReadme(results: Json): void {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  const tables = readTables(readme);
  const taxTable = tables.find((table) => table.header[1] === 'o200k/text');
  const evalTable = tables.find((table) => table.header[1] === 'toolArg before');
  if (!taxTable || !evalTable) {
    report(
      'README tables match bench results',
      false,
      'token-tax or eval table missing from README',
    );
    return;
  }
  const problems: string[] = [];
  if (
    taxTable.rows.length !== PERTURBATION_IDS.length ||
    evalTable.rows.length !== PERTURBATION_IDS.length
  ) {
    problems.push('row count mismatch');
  }
  const expectedTax = expectedTaxCells(results);
  const expectedEval = expectedEvalCells(results);
  for (const [id, expected] of expectedTax) {
    const row = taxTable.rows.find((cells) => cells[0] === id);
    if (!row) {
      problems.push(`tax table missing row ${id}`);
      continue;
    }
    if (row.slice(1).join('|') !== expected.join('|')) {
      problems.push(`tax table row ${id} does not match results.json`);
    }
  }
  for (const [id, expected] of expectedEval) {
    const row = evalTable.rows.find((cells) => cells[0] === id);
    if (!row) {
      problems.push(`eval table missing row ${id}`);
      continue;
    }
    if (row.slice(1).join('|') !== expected.join('|')) {
      problems.push(`eval table row ${id} does not match results.json`);
    }
  }
  report(
    'README tables match bench results',
    problems.length === 0,
    problems.length === 0 ? 'all cells verified against results.json' : problems.join('; '),
  );
}

// ---------------------------------------------------------------------------
// 9. Token-tax completeness
// ---------------------------------------------------------------------------

function checkTokenTaxCompleteness(results: Json): void {
  const tokenTax = results.tokenTax as Record<string, Record<string, Record<string, number>>>;
  const median = results.tokenTaxMedian as Record<string, Record<string, number>>;
  const problems: string[] = [];
  for (const tokenizerName of TOKENIZERS) {
    for (const corpus of CORPORA) {
      for (const id of PERTURBATION_IDS) {
        const value = tokenTax[tokenizerName]?.[corpus]?.[id];
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          problems.push(`${tokenizerName}/${corpus}/${id}`);
        }
      }
      const med = median[tokenizerName];
      for (const id of PERTURBATION_IDS) {
        const value = med?.[id];
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          problems.push(`median ${tokenizerName}/${id}`);
        }
      }
    }
  }
  report(
    'token-tax completeness (zero NaN, both tokenizers)',
    problems.length === 0,
    problems.length === 0 ? '48 tax cells + 16 medians all finite' : problems.join('; '),
  );
}

// ---------------------------------------------------------------------------
// 10. Chart validity
// ---------------------------------------------------------------------------

function svgWellFormed(svg: string): string | null {
  if (!svg.startsWith('<svg') || !svg.trimEnd().endsWith('</svg>')) {
    return 'missing svg root element';
  }
  if (!svg.includes('width="760"') || !svg.includes('height="520"')) {
    return 'wrong dimensions';
  }
  const entityRe = /&(amp|lt|gt|quot|apos|#\d+|#x[0-9A-Fa-f]+);/g;
  if (svg.replace(entityRe, '').includes('&')) {
    return 'unescaped ampersand';
  }
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  const stack: string[] = [];
  let match = tagRe.exec(svg);
  while (match) {
    const name = match[1];
    const selfClosing = match[3] === '/';
    if (match[0].startsWith('</')) {
      const open = stack.pop();
      if (open !== name) {
        return `mismatched closing tag ${name}`;
      }
    } else if (!selfClosing) {
      stack.push(name ?? '');
    }
    match = tagRe.exec(svg);
  }
  if (stack.length > 0) {
    return `unclosed tags: ${stack.join(', ')}`;
  }
  if (svg.includes('>undefined<') || svg.includes('>NaN<')) {
    return 'chart contains undefined or NaN text';
  }
  return null;
}

function checkChart(): void {
  const chartRun = run('bun', ['run', 'chart']);
  if (chartRun.status !== 0 || !existsSync(CHART_SVG)) {
    report('chart valid (760x520 SVG)', false, 'chart generation failed');
    return;
  }
  const svg = readFileSync(CHART_SVG, 'utf8');
  const problem = svgWellFormed(svg);
  report(
    'chart valid (760x520 SVG)',
    problem === null,
    problem ?? 'well-formed, escaped, correct size',
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): void {
  console.log(`release gate for fa-agent-robustness (${process.platform})`);
  checkHygiene();
  checkBiome();
  checkTsc();
  checkTests();
  checkPropertySuites();
  checkCoverage();
  const { results } = checkReproducibility();
  if (results) {
    checkReadme(results);
    checkTokenTaxCompleteness(results);
  } else {
    report('README tables match bench results', false, 'skipped: no bench results');
    report(
      'token-tax completeness (zero NaN, both tokenizers)',
      false,
      'skipped: no bench results',
    );
  }
  checkChart();
  if (failures.length === 0) {
    console.log('GATE PASSED — all checks green.');
    process.exit(0);
  }
  console.log(`GATE FAILED — ${failures.length} check(s) red: ${failures.join(', ')}`);
  process.exit(1);
}

main();
