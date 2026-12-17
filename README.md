# fa-agent-robustness

A measured catalogue of what Persian script variation does to agent infrastructure. Persian text reaches production agents in several invisible spellings: zero-width non-joiner (ZWNJ) present or missing, three different digit systems (Persian, Arabic-Indic, Latin), Arabic yeh/kaf code points standing in for the Persian ones, bidi control marks, and tatweel stretching. Same words, different bytes, different bills.

This repo turns that chaos into numbers you can defend in a design review. It measures two things on committed, hand-written Persian fixtures (a 40-sentence corpus, a weather tool schema, ten agent-turn JSONL samples, a PII corpus, and a 12-document retrieval corpus):

1. **Token tax**: how many more (or fewer) tokens a perturbed version of the same text costs on two offline tokenizers, `o200k_base` and `cl100k_base`.
2. **Task damage and repair**: how four deterministic agent-infrastructure evals degrade under each perturbation, and how much of the damage a small, ordered normalizer repairs.

## Headline findings

- Tatweel stretching (`ســـلام`) is the most expensive habit: **2.419x** tokens on `o200k_base` and **2.516x** on `cl100k_base` for the sentence corpus. The same Persian sentence can cost about 2.5x more tokens depending on which characters your user typed.
- Bidi control marks (RLM/LRM/ALM), invisible in most terminals, double the bill: **2.230x** on `o200k_base` and **1.802x** on `cl100k_base`.
- Some variation is *cheaper but wrong*: converting Persian digits to Latin digits cuts cost to **0.892x** on `cl100k_base`, and removing ZWNJ cuts it to **0.982x**/`0.984x`. A cost-obsessed pipeline would reward the corrupted text.
- Damage is real and task-dependent: tool-argument exact match drops to 0.000 (bidi, tatweel), PII recall drops to 0.200 (digits, bidi), retrieval hit@3 drops to 0.000 (bidi). A five-rule normalizer restores every active evaluation to 1.000 on this corpus.
- On correctly typed Persian, yeh/kaf remapping and ZWNJ insertion are no-ops, so those rows are committed as **null results** with reasons rather than as fake 1.000 scores.

## Install

```bash
git clone <repository-url>
cd fa-agent-robustness
bun install --frozen-lockfile
```

Requires Bun 1.3.14 (CI pins it; any recent 1.3.x works). Both tiktoken encodings are bundled in `node_modules` via `js-tiktoken` 1.0.20, so everything runs offline.

## Quickstart

```bash
bun run bench                      # compute every published number, print the tables
bun run chart                      # render bench/results/chart.svg (760x520)
bun src/cli/index.ts tax           # the token-tax table
bun src/cli/index.ts evals         # the four-eval table plus null results
bun src/cli/index.ts normalize fixtures/sample-input.txt
```

`tax` prints the tax table for both tokenizers across three corpora. `evals` prints the four-eval table; perturbations that never fire on an eval's corpus print `null` and are listed with reasons below the table. `normalize <file>` prints the normalized text of a file (default rules, Latin digit target).

## Token tax (measured)

tax = tokens(perturbed) / tokens(clean), computed by `bun run bench` over the committed fixtures.

| perturbation | o200k/text | o200k/schema | o200k/turns | cl100k/text | cl100k/schema | cl100k/turns | o200k/median | cl100k/median |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| zwnj-remove | 0.982 | 0.975 | 0.992 | 0.984 | 0.978 | 0.995 | 0.982 | 0.984 |
| zwnj-insert | 1.013 | 1.017 | 1.003 | 1.007 | 1.016 | 1.002 | 1.013 | 1.007 |
| yeh-arabic-to-persian | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 |
| kaf-arabic-to-persian | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 |
| digits-persian-to-arabic-indic | 1.015 | 1.017 | 1.010 | 1.000 | 1.000 | 1.000 | 1.015 | 1.000 |
| digits-to-latin | 0.939 | 0.983 | 0.972 | 0.892 | 0.934 | 0.926 | 0.972 | 0.926 |
| bidi-insert | 2.230 | 1.675 | 1.568 | 1.802 | 1.555 | 1.495 | 1.675 | 1.555 |
| tatweel-insert | 2.419 | 1.767 | 1.635 | 2.516 | 2.033 | 1.902 | 1.767 | 2.033 |

The corpora are `text` (the 40-sentence corpus), `schema` (the JSON weather tool schema), and `turns` (the agent-turn JSONL lines). The 1.000 rows for yeh and kaf are not bugs: our fixtures are correctly typed Persian, so those perturbations never change a byte (see the null-results policy below for the eval side of the same decision).

## Task damage and repair (measured)

Rates over each eval's corpus, before and after normalization. `null` means the perturbation leaves every sample of that corpus unchanged.

| perturbation | toolArg before | toolArg after | structured before | structured after | pii before | pii after | hit@3 before | hit@3 after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| zwnj-remove | 0.625 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0.875 | 1.000 |
| zwnj-insert | null | null | 1.000 | 1.000 | 1.000 | 1.000 | null | null |
| yeh-arabic-to-persian | null | null | null | null | null | null | null | null |
| kaf-arabic-to-persian | null | null | null | null | null | null | null | null |
| digits-persian-to-arabic-indic | 0.500 | 1.000 | 1.000 | 1.000 | 0.200 | 1.000 | 0.875 | 1.000 |
| digits-to-latin | 0.500 | 1.000 | 1.000 | 1.000 | 0.200 | 1.000 | 0.875 | 1.000 |
| bidi-insert | 0.000 | 1.000 | 0.000 | 1.000 | 0.200 | 1.000 | 0.000 | 1.000 |
| tatweel-insert | 0.000 | 1.000 | 0.000 | 1.000 | 1.000 | 1.000 | 0.250 | 1.000 |

The four evals are: `toolArgMatch` (exact-match rate of perturbed tool-argument JSON), `structuredOutput` (JSON validity plus exact shape of perturbed model outputs), `piiRecall` (micro recall of Persian-digit-centric regex detectors for phones, 10-digit national IDs, and emails), and `retrievalHitAtK` (hit@3 on an IDF-weighted bag-of-words ranker). Full definitions live in BENCHMARKS.md.

## The normalize contract

`src/core/normalize.ts` is an ordered pipeline of five toggleable rules: `mapArabicChars`, `stripBidi`, `collapseTatweel`, `zwnjCanonical` (a small, fixture-tuned compound map), and `unifyDigits` (single target system, default Latin). The contract is enforced by fast-check property tests and the release gate:

- **Pure and deterministic**: the same input and options always yield the same output.
- **Idempotent**: `normalize(x) === normalize(normalize(x))` for every option combination.
- **Digit-loss-free**: the multiset of digit *values* is preserved by every rule combination across all three digit systems, so `۱۲۳`, `١٢٣`, and `123` unify without ever losing an amount.

Fallible operations return `Result` values (`{ ok: true, value }` or `{ ok: false, error }`); an unknown digit target is rejected, never guessed.

## Repo layout

| path | contents |
| --- | --- |
| src/core | types, perturbation engine, normalizer, token tax, corpora, the four evals |
| src/cli | commander 15 entry (tax / normalize / evals) and pure table builders |
| fixtures | 40 real Persian sentences, weather tool schema and calls, agent turns (TS + JSONL), PII corpus, retrieval corpus, sample input |
| test/unit, test/integration, test/adversarial | 98 tests: exact strings, fast-check properties, determinism, CLI-vs-bench equality, reproducibility, degenerate inputs |
| bench | bench.ts (results.json, results.csv), chart.ts (chart.svg) |
| scripts | gate.ts, the release gate |
| .github/workflows | CI: lint, types, tests, release gate, bench smoke on ubuntu and macOS |

## Scripts

| command | what it does |
| --- | --- |
| `bun run bench` | computes every published number; writes `bench/results/results.json` and `results.csv` |
| `bun run chart` | renders `bench/results/chart.svg` from the committed results |
| `bun run gate` | hygiene, biome, tsc, test floor, property suites, coverage floor, reproducibility, README verification, chart validation |
| `bun run lint` / `bun run types` / `bun test` | biome check, tsc, the test suite |

## Reproducing every number

Every number in the tables above is produced by `bun run bench` from the committed fixtures, nothing is hand-entered. The release gate re-verifies this end to end: it re-runs bench twice and requires the measurement payload to deep-equal the committed `results.json`, and it parses both README tables cell by cell against `results.json`. To reproduce:

```bash
bun install --frozen-lockfile
bun run bench     # tables are printed; results.json and results.csv are written
bun run gate      # ends with: GATE PASSED — all checks green.
```

CI does the same on `ubuntu-latest` and `macos-latest` with Bun 1.3.14. The `env` block in `results.json` records only `bunVersion` and `platform` (provenance), no timestamps, so the measurement payload is byte-stable across runs on the same toolchain.

Scope and known gaps are listed in LIMITATIONS.md; design rationale is in DECISIONS.md, and the failure modes this catalogue documents are in FAILURES.md.
