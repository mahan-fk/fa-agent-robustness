/**
 * CLI entry point (commander 15). Exit code contract:
 * - help and version print and exit 0
 * - usage errors (unknown command or option, missing argument) exit 2
 * - runtime errors (unreadable file) exit 1
 */

import { readFileSync } from 'node:fs';
import { Command, type CommanderError } from 'commander';
import { normalize } from '../core/normalize';
import type { Result } from '../core/types';
import { evalsTable, taxTable } from './tables';

export const CLI_VERSION = '0.1.0';

export function readTextFile(path: string): Result<string> {
  try {
    return { ok: true, value: readFileSync(path, 'utf8') };
  } catch {
    return { ok: false, error: `cannot read file: ${path}` };
  }
}

export function main(argv: string[]): void {
  const program = new Command();
  program
    .name('fa-agent-robustness')
    .description('Measured catalogue of what Persian script variation does to agent infrastructure')
    .version(CLI_VERSION);
  program.exitOverride((err: CommanderError) => {
    process.exit(err.exitCode === 0 ? 0 : 2);
  });
  program
    .command('tax')
    .description('Print the token-tax table for both tokenizers')
    .action(() => {
      console.log(taxTable());
    });
  program
    .command('normalize <file>')
    .description('Print the normalized content of a text file')
    .action((file: string) => {
      const loaded = readTextFile(file);
      if (!loaded.ok) {
        console.error(loaded.error);
        process.exitCode = 1;
        return;
      }
      const result = normalize(loaded.value);
      if (!result.ok) {
        console.error(result.error);
        process.exitCode = 1;
        return;
      }
      console.log(result.value);
    });
  program
    .command('evals')
    .description('Print the four-eval table with null results')
    .action(() => {
      console.log(evalsTable());
    });
  program.parse(argv);
}

if (import.meta.main) {
  main(process.argv);
}
