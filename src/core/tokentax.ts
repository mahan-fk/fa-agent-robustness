/**
 * Token accounting over the two offline js-tiktoken encodings.
 *
 * Both encodings (o200k_base and cl100k_base) load from node_modules with
 * no network access, and each is created lazily exactly once per process.
 *
 * tax = tokenCount(perturbed) / tokenCount(clean). Empty input on either
 * side yields 1, and the result is always finite: this function never
 * returns NaN.
 */

import { getEncoding, type Tiktoken } from 'js-tiktoken';

export type TokenizerName = 'o200k_base' | 'cl100k_base';

export const TOKENIZER_NAMES: readonly TokenizerName[] = ['o200k_base', 'cl100k_base'];

const encoders: Partial<Record<TokenizerName, Tiktoken>> = {};

export function tokenizer(name: TokenizerName): Tiktoken {
  const cached = encoders[name];
  if (cached) {
    return cached;
  }
  const created = getEncoding(name);
  encoders[name] = created;
  return created;
}

export function tokenCount(text: string, name: TokenizerName = 'o200k_base'): number {
  return tokenizer(name).encode(text).length;
}

export function tokenTax(
  clean: string,
  perturbed: string,
  name: TokenizerName = 'o200k_base',
): number {
  const cleanCount = tokenCount(clean, name);
  const perturbedCount = tokenCount(perturbed, name);
  if (cleanCount === 0 || perturbedCount === 0) {
    return 1;
  }
  const ratio = perturbedCount / cleanCount;
  return Number.isFinite(ratio) ? ratio : 1;
}
