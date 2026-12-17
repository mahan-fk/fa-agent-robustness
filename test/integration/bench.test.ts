import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '../..');
const RESULTS = join(ROOT, 'bench/results/results.json');
const CSV = join(ROOT, 'bench/results/results.csv');

function runBench(): void {
  const result = spawnSync('bun', ['bench/bench.ts'], { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`bench failed: ${result.stderr}`);
  }
}

describe('bench reproducibility', () => {
  test('running bench twice produces an identical results.json', () => {
    runBench();
    const first = readFileSync(RESULTS, 'utf8');
    runBench();
    const second = readFileSync(RESULTS, 'utf8');
    expect(second).toBe(first);
  });

  test('env records bunVersion and platform only, with no timestamps', () => {
    const parsed = JSON.parse(readFileSync(RESULTS, 'utf8')) as {
      env: Record<string, unknown>;
    };
    expect(Object.keys(parsed.env).sort()).toEqual(['bunVersion', 'platform']);
    expect(typeof parsed.env.bunVersion).toBe('string');
    expect((parsed.env.bunVersion as string).length).toBeGreaterThan(0);
    expect(typeof parsed.env.platform).toBe('string');
  });

  test('results.csv exists with a header row and eight perturbation rows', () => {
    const csv = readFileSync(CSV, 'utf8');
    const lines = csv.trim().split('\n');
    expect(lines.length).toBe(9);
    expect(lines[0]).toContain('perturbation');
    expect(lines[0]).toContain('o200k_base_text');
    expect(lines[0]).toContain('cl100k_base_text');
    expect(lines[1]?.startsWith('zwnj-remove,')).toBe(true);
    expect(lines[8]?.startsWith('tatweel-insert,')).toBe(true);
  });
});
