import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { evalsTable, formatCell, taxTable } from '../../src/cli/tables';
import { normalize } from '../../src/core/normalize';

const ROOT = join(import.meta.dir, '../..');

interface CliResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function runCli(args: string[]): CliResult {
  const result = spawnSync('bun', ['src/cli/index.ts', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

describe('exit code contract', () => {
  test('help prints usage and exits 0', () => {
    const result = runCli(['--help']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Usage:');
  });

  test('version prints and exits 0', () => {
    const result = runCli(['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('0.1.0');
  });

  test('unknown command exits 2', () => {
    const result = runCli(['nope']);
    expect(result.status).toBe(2);
  });

  test('unknown option exits 2', () => {
    const result = runCli(['tax', '--bogus']);
    expect(result.status).toBe(2);
  });

  test('normalize without a file argument exits 2', () => {
    const result = runCli(['normalize']);
    expect(result.status).toBe(2);
  });
});

describe('normalize command', () => {
  test('prints the normalized content of the committed sample file', () => {
    const raw = readFileSync(join(ROOT, 'fixtures/sample-input.txt'), 'utf8');
    const expected = normalize(raw);
    if (!expected.ok) {
      throw new Error(expected.error);
    }
    const result = runCli(['normalize', 'fixtures/sample-input.txt']);
    expect(result.status).toBe(0);
    expect(result.stdout.trimEnd()).toBe(expected.value.trimEnd());
  });

  test('fails with exit 1 and a message for a missing file', () => {
    const result = runCli(['normalize', 'fixtures/does-not-exist.txt']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('cannot read file');
  });
});

describe('tax table matches committed bench results', () => {
  test('every printed cell equals the results.json cell', () => {
    interface TaxResults {
      tokenTax: Record<string, Record<string, Record<string, number>>>;
    }
    const committed = JSON.parse(
      readFileSync(join(ROOT, 'bench/results/results.json'), 'utf8'),
    ) as TaxResults;
    const result = runCli(['tax']);
    expect(result.status).toBe(0);
    const lines = result.stdout.trim().split('\n');
    expect(lines.length).toBe(9);
    const corpora = ['text', 'schema', 'agentTurns'];
    const tokenizers = ['o200k_base', 'cl100k_base'];
    for (const line of lines.slice(1)) {
      const cells = line.trim().split(/\s+/);
      expect(cells.length).toBe(7);
      const id = cells[0];
      if (!id) {
        throw new Error('tax table row without an id');
      }
      let column = 1;
      for (const tokenizerName of tokenizers) {
        for (const corpus of corpora) {
          const expected = committed.tokenTax[tokenizerName]?.[corpus]?.[id];
          expect(expected).toBeDefined();
          expect(cells[column]).toBe(expected?.toFixed(3));
          column++;
        }
      }
    }
  });
});

describe('evals table matches committed bench results', () => {
  test('every printed cell equals the results.json cell, nulls included', () => {
    interface EvalResults {
      evals: Record<
        string,
        { before: Record<string, number | null>; after: Record<string, number | null> }
      >;
    }
    const committed = JSON.parse(
      readFileSync(join(ROOT, 'bench/results/results.json'), 'utf8'),
    ) as EvalResults;
    const result = runCli(['evals']);
    expect(result.status).toBe(0);
    const table = result.stdout.split('Null results:')[0]?.trim() ?? '';
    const lines = table.split('\n');
    expect(lines.length).toBe(9);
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
    for (const line of lines.slice(1)) {
      const cells = line.trim().split(/\s+/);
      expect(cells.length).toBe(9);
      const id = cells[0];
      if (!id) {
        throw new Error('evals table row without an id');
      }
      for (let i = 0; i < columns.length; i++) {
        const [evalName, phase] = columns[i] ?? [];
        if (!evalName || !phase) {
          throw new Error('unreachable column');
        }
        const expected = committed.evals[evalName]?.[phase]?.[id];
        expect(expected).toBeDefined();
        expect(cells[i + 1]).toBe(expected === null ? 'null' : expected?.toFixed(3));
      }
    }
    expect(result.stdout).toContain('Null results:');
  });
});

describe('table builders (direct import)', () => {
  test('formatCell renders null and fixed-precision numbers', () => {
    expect(formatCell(null)).toBe('null');
    expect(formatCell(0.5)).toBe('0.500');
    expect(formatCell(1)).toBe('1.000');
  });

  test('taxTable rows carry the committed results.json cells', () => {
    interface TaxResults {
      tokenTax: Record<string, Record<string, Record<string, number>>>;
    }
    const committed = JSON.parse(
      readFileSync(join(ROOT, 'bench/results/results.json'), 'utf8'),
    ) as TaxResults;
    const lines = taxTable().trim().split('\n');
    expect(lines.length).toBe(9);
    const corpora = ['text', 'schema', 'agentTurns'];
    const tokenizers = ['o200k_base', 'cl100k_base'];
    for (const line of lines.slice(1)) {
      const cells = line.trim().split(/\s+/);
      expect(cells.length).toBe(7);
      const id = cells[0];
      if (!id) {
        throw new Error('tax table row without an id');
      }
      let column = 1;
      for (const tokenizerName of tokenizers) {
        for (const corpus of corpora) {
          const expected = committed.tokenTax[tokenizerName]?.[corpus]?.[id];
          expect(expected).toBeDefined();
          expect(cells[column]).toBe(expected?.toFixed(3));
          column++;
        }
      }
    }
  });

  test('evalsTable lists every committed null result with a reason', () => {
    const table = evalsTable();
    expect(table).toContain('Null results:');
    expect(table).toContain('toolArgMatch/zwnj-insert');
    expect(table).toContain('leaves every toolArgMatch sample unchanged');
    const dataRows = table.split('Null results:')[0]?.trim().split('\n').slice(1) ?? [];
    expect(dataRows.length).toBe(8);
  });
});
