# PROJECT_REVIEW.md — fa-agent-robustness

Internal engineering review. All numbers were re-verified by executing the commands on 2026-12-18 (Bun 1.3.14, Linux, js-tiktoken 1.0.20 offline); transcript at the end. The README is the public contract; this file is for the author and reviewers.

## 1. What the project is

A measured catalogue of what Persian script variation does to agent infrastructure: eight perturbations (ZWNJ remove/insert, Arabic yeh/kaf, three digit systems, bidi marks, tatweel) measured on two offline tokenizers (`o200k_base`, `cl100k_base` via js-tiktoken 1.0.20) and four deterministic evals (tool-argument match, structured output, PII recall, retrieval hit@3), plus the repair half: a digit-safe, idempotent `normalize()` with fast-check property suites and committed null results. v0.1.0, pre-release, no npm package, no external users. 5 commits, tag `v0.1.0`. LICENSE file was missing at audit time and is added at packaging (MIT, per package.json).

The one-line framing: **Unicode differences invisible to humans, expensive for agents.** An engineering contribution to Persian-language AI infrastructure, deliberately measured rather than asserted.

## 2. Architecture

| Module | Responsibility |
| --- | --- |
| `src/core/normalize.ts` | the five ordered rules (`mapArabicChars`, `stripBidi`, `collapseTatweel`, `zwnjCanonical`, `unifyDigits`) behind `normalize()`; `Result<string>` with explicit `digitTarget` validation |
| `src/core/perturb.ts` | `PERTURBATIONS`: eight pure `(id, label, apply)` records in catalogue order, used by every table, the CSV, and the chart so rows cannot drift |
| `src/core/tokentax.ts` | `tokenCount`, `tokenTax` (ratio, never NaN), lazy per-process encoder singletons |
| `src/core/evals.ts` | `runToolArgMatch`, `runStructuredOutput`, `runPiiRecall`, `runRetrievalHitAtK`, `runAllEvals`, each returning before/after scores plus generated `null` reasons |
| `src/cli/index.ts` | `tax`, `evals`, `normalize <file>` |
| `bench/`, `scripts/gate.ts` | the measurement base and the 10-check gate that re-runs bench twice, verifies every README cell against `results.json`, and validates the chart |

One measurement base, three consumers (bench, CLI, docs), one verifier (gate): the same `results.json` feeds the README tables, the CLI output, and the chart, and the gate refuses a README cell that does not match the committed bench payload.

## 3. Core abstractions

- **Perturbation engine**: fixtures stay correct Persian; variants are derived, so every measurement starts from a known-good baseline. `zwnj-insert` only inserts at morpheme boundaries (the defensible definition of the variant; its over-application to words like میدان is realistic user behavior, documented, not special-cased).
- **Null-results policy**: a perturbation that never fires on an eval's corpus yields `null` with a generated reason, committed in `results.json`, printed by the CLI, and listed in the README. Reporting 1.000 would fabricate a survived claim about a case never exercised. The tax side of the same decision: the tax of an unchanged string is a real measurement (exactly 1.000).
- **Digit-safety as a property**: the multiset of digit values (0-9 counts, order ignored) survives every rule combination and every source digit system, enforced by fast-check over an alphabet containing all three digit systems, both yeh/kaf variants, ZWNJ, bidi marks, and tatweel.
- **Reproducibility contract**: the gate re-runs bench twice and requires the measurement payload to deep-equal the committed `results.json`; the env block (`bunVersion`, `platform`) is provenance, not payload, so the artifact is byte-stable across runs and CI matrix legs.

## 4. Public API surface

`normalize`, `DEFAULT_NORMALIZE_OPTIONS`, `NO_NORMALIZE_OPTIONS` (normalize); `PERTURBATIONS` (perturb); `tokenCount`, `tokenTax`, `TOKENIZER_NAMES` (tokentax); `runAllEvals`, `runToolArgMatch`, `runStructuredOutput`, `runPiiRecall`, `runRetrievalHitAtK` (evals). No `exports` map yet; import from source paths (a package surface is a publishing-time decision).

## 5. Dependencies and runtime

`commander` 15.1.0 and `js-tiktoken` 1.0.20 (both encodings bundled; everything runs offline, no downloads at bench time). Dev: biome, typescript, fast-check. Bun 1.3.14 (CI pins it). The offline choice is load-bearing: tiktoken downloads crash-loop air-gapped deployments (litellm #23218), and a catalogue claiming reproducibility cannot depend on a network service.

## 6. Execution workflow

`bun run bench` computes every published number and writes `results.json`/`results.csv`; `bun run chart` renders the 760x520 SVG; the CLI prints the tax and eval tables (`tax`, `evals`) and normalizes files (`normalize`); `bun run gate` re-runs the whole verification including the README table check. The CLI never writes files.

## 7. Key design decisions (full rationale in DECISIONS.md)

1. js-tiktoken offline, pinned: two bundled encodings, byte-reproducible measurements, stated as two encodings rather than a universal law.
2. Null results committed, not hidden: the honest split between a real 1.000 (tax of unchanged text) and a vacuous score (eval over unchanged corpus).
3. Per-rule ablations published: no single rule repairs everything; `stripBidi`/`collapseTatweel` carry structured output, `unifyDigits` owns PII recall, `zwnjCanonical` is weakest alone. The argument for a composed pipeline, measured.
4. Reproducibility over env data: drop dates entirely (not just ignore them) so the payload is byte-stable; env keys are provenance only.
5. Coverage exemption stated: the CLI entry is exercised through subprocess tests the profiler cannot see; a source file no test loads fails the gate instead of silently counting as covered.

## 8. Testing discipline

101 tests across 9 files: unit tests pin exact strings with invisible code points written as explicit escapes rather than eyeballed; fast-check properties cover idempotence and digit-multiset preservation; integration tests assert CLI output, bench output, and committed `results.json` agree cell by cell; adversarial tests fix outcomes for empty strings, ASCII-only input, marks-only strings, 500-digit runs, mixed-script text. Release gate (10 checks incl. the README table verification): test floor 60, coverage 97.4% lines / 98.8% functions (one stated exemption), property suites, bench reproducibility (payload deep-equal), README cells verified, token-tax completeness (zero NaN, both tokenizers, 48 cells + 16 medians), chart validity, hygiene. CI on ubuntu + macos.

## 9. Evidence inventory

| Claim | Measured | How | Environment | Deterministic | Synthetic / production |
| --- | --- | --- | --- | --- | --- |
| 101 tests, 0 fail (1,347 expects, 9 files) | suite | `bun test`, 2026-12-18 | Bun 1.3.14, Linux | yes | n/a |
| Gate green incl. README cells verified against results.json | release gate | `bun run gate`, 2026-12-18 (re-run after README revision) | same | yes | n/a |
| Tatweel tax 2.419x (o200k) / 2.516x (cl100k); bidi 2.230x / 1.802x; digits-to-Latin 0.939x / 0.892x; all 8 rows x 8 columns | token ratio over three corpora | `bun run bench`, committed fixtures | same, both encodings offline | yes | synthetic: 40-sentence corpus, one tool schema, 10 agent-turn JSONL samples |
| Eval damage/repair table (bidi, tatweel zero tool-arg and structured output; PII 0.200; normalize restores 1.000) | eval rates before/after | deterministic evals over committed corpora | same | yes | synthetic: 8 tool-arg calls, 10 PII texts/spans, 12 documents / 8 queries |
| Per-rule ablation table | mean after-score per single rule | bench | same | yes | synthetic |
| Yeh/kaf: no change on correctly typed fixtures (null rows; tax 1.000) | null-result policy | bench + gate | same | yes | synthetic |
| Idempotence and digit-multiset preservation | properties | fast-check suites | same | yes (seeded) | n/a |
| 15x cross-language tokenizer disparity | third-party finding | Petrov et al. 2023 (arXiv:2305.15425) | n/a | n/a | upstream fact; between languages, not Persian variants |
| Persian corpus statistics (ZWNJ 19-96/1,000 words; 7% yeh/kaf; 14% mixed digits) | third-party finding | Gaokerena (arXiv:2608.00932) | n/a | n/a | upstream fact |

No production traffic was measured, and no claim about it is made. The corpus-level tax is the honest aggregate for a cost claim; the max per-sentence ratio can exceed it.

## 10. Technical limitations (full list in LIMITATIONS.md)

No live tokenizers (two bundled encodings through one JavaScript implementation). PII detectors are regexes, not models, deliberately Persian-digit centric. Small, single-domain, synthetic fixtures (one register: everyday support, weather, orders, addresses). The ZWNJ compound map is small and fixture-tuned; a production normalizer needs a lexicon-backed pass. Corpus-level tax, not per-sentence distributions. The retrieval ranker is a toy (IDF bag-of-words, deterministic tie-breaking) measuring tokenization-layer sensitivity, not ranker quality.

## 11. Integration scenarios

- A preprocessing layer for Persian-facing agent pipelines (tool arguments, retrieval keys, exact matching) with the dangerous-defaults documented.
- Eval suites for multilingual agents: the four evals are copyable blueprints for measuring script sensitivity deterministically.
- Cost estimation: the tax table gives concrete multipliers for prompt-caching and billing conversations.

## 12. What a reviewer should challenge (and where the answer lives)

- "Two tokenizers is thin." True and stated (LIMITATIONS.md): treat the numbers as two encodings, not a universal law; vendor tokenizers drift.
- "The corpus is tiny and synthetic." Exact for this corpus, directional for Persian at large; the README says both, and the null results are part of the contribution, not a gap.
- "Normalization could hurt." It can, which is why the dangerous habits are documented (blanket ZWNJ deletion destroys correct morphology; bidi removal is a policy decision; careless digit conversion corrupts data). The digit-safety property is the answer to the last one.
- "Does normalization improve model accuracy?" Not measured, not claimed. Only infrastructure evals are measured; the README refuses the stronger claim explicitly.
- "Doesn't hazm already normalize Persian?" hazm normalizes (ZWNJ/tatweel among others); what it does not do, on the pages opened, is measure the agent-infrastructure impact, which is this catalogue's contribution. Stated as a comparison with links, hedged.
- "What went wrong during development?" FAILURES.md: the first `zwnj-insert` implementation interpolated a character-range constant into a regex without the surrounding brackets, so the class matched a literal string of escapes, the perturbation silently became a no-op, and the first bench showed tax 1.000 everywhere. Caught by refusing to accept an all-1.000 row; locked in with escape-literal unit tests. Invisible-character code needs escape-literal tests, not eyeballing.

## 13. Verification transcript (2026-12-18, re-run after the README revision)

```text
$ bun test
 101 pass / 0 fail / 1347 expect() calls / Ran 101 tests across 9 files.

$ bun run gate
[PASS] README tables match bench results: all cells verified against results.json
[PASS] token-tax completeness (zero NaN, both tokenizers): 48 tax cells + 16 medians all finite
...
GATE PASSED — all checks green.

$ bun src/cli/index.ts normalize fixtures/sample-input.txt
(Persian digits unified to Latin, ZWNJ compounds canonicalized; digit values unchanged)
```
