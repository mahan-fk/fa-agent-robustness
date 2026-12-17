# Changelog

## 0.1.0

Initial release of fa-agent-robustness, a measured catalogue of what Persian script variation does to agent infrastructure.

- Eight deterministic perturbations (ZWNJ remove/insert, Arabic yeh/kaf to Persian, Persian digits to Arabic-Indic, digits to Latin, bidi marks, tatweel) applied to committed, hand-written Persian fixtures: a 40-sentence corpus, a weather tool schema with 8 tool-argument calls, 10 agent-turn JSONL samples, a PII corpus, and a 12-document retrieval corpus with 8 labeled queries.
- Token-tax measurement over `o200k_base` and `cl100k_base` via offline js-tiktoken 1.0.20, on three corpora, with medians and NaN-proof guards.
- Four deterministic evals (toolArgMatch, structuredOutput, piiRecall, retrievalHitAtK) scored before and after normalization, with null results committed and listed rather than dropped.
- An ordered, idempotent, digit-loss-free normalizer with five toggleable rules, verified by fast-check properties.
- A commander 15 CLI (`tax`, `normalize <file>`, `evals`) whose printed tables are verified cell-by-cell against committed bench results.
- Bench artifacts (`results.json`, `results.csv`), a zero-dependency SVG chart, a self-contained release gate, and CI that runs lint, types, tests, the gate, and a bench smoke on ubuntu and macOS.
