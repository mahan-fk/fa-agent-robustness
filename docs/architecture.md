# Architecture

fa-agent-robustness is deliberately small: one core module per concept, fixtures as data, and a bench that is the single source of every published number. Nothing talks to the network; nothing depends on wall-clock time or randomness, so every artifact is reproducible byte for byte.

## Module map

```
fixtures/              committed Persian data (hand-written, no generation step)
  sentences.ts         40 real sentences: weather, orders, support, addresses
  toolSchema.ts        get_weather schema + 8 clean tool-argument calls
  agentTurns.ts        10 agent turns (user / assistant / tool)
  agent-turns.jsonl    the same turns as committed JSONL (kept in sync by a test)
  pii.ts               10 texts with labeled synthetic PII spans
  retrieval.ts         12 documents + 8 labeled queries
  sample-input.txt     input for `normalize` smoke runs

src/core/
  types.ts             Result<T>, option/perturbation/eval types, character constants
  perturb.ts           the 8 perturbations as pure functions (id, label, apply)
  normalize.ts         ordered, toggleable, idempotent normalization rules
  tokentax.ts          lazy js-tiktoken singletons + tax with NaN-proof guards
  corpora.ts           the three token-tax corpora built from fixtures
  evals.ts             the four evals, detectors, and the retrieval ranker

src/cli/
  tables.ts            pure table builders shared by CLI and tests
  index.ts             commander 15 wiring (tax / normalize / evals)

bench/                 bench.ts, chart.ts, results/ (results.json, results.csv, chart.svg)
scripts/gate.ts        the release gate (self-contained: spawnSync + fs only)
```

## Data flow

Fixtures are the only input. The perturbation engine derives variants from clean text, so every measurement starts from a known-good baseline; nothing is sampled at runtime. `bench.ts` composes three corpora from the fixtures (sentences, schema JSON, JSONL lines), runs every perturbation through both tokenizers, runs the four evals, computes medians and a per-rule ablation, and writes `results.json` and `results.csv`. The printed markdown tables are exactly what README embeds, which is what the gate later parses back and verifies cell by cell. `chart.ts` is a pure function of `results.json`.

The CLI never recomputes differently: `tax` and `evals` call the same `taxTable()` and `evalsTable()` builders that the tests import, and integration tests assert that every printed cell equals the committed `results.json` cell. One source of truth, three consumers (bench, CLI, docs), one verifier (gate).

## Determinism and the Result pattern

Every table is a pure function of committed data: fixed iteration order (the `PERTURBATIONS` array order), deterministic tie-breaking in the retrieval ranker (score descending, then document id ascending), and no timestamps in any artifact. `env` in `results.json` carries only `bunVersion` and `platform` as provenance; the reproducibility contract compares the measurement payload, so the gate stays green on both CI operating systems even though `platform` differs.

Fallible operations return `Result` values instead of throwing or returning nulls loosely: `normalize` rejects unknown digit targets with `{ ok: false, error }`, and the CLI's file loader reports unreadable files the same way. Operations that cannot fail (the evals, whose options are compile-time constants) are total functions.

## The null-results channel

Each eval returns per-perturbation scores for `before` and `after` normalization, plus a `nulls` list. A perturbation that never changes any sample of an eval's corpus yields `null` for that eval, with a generated reason, instead of a vacuous 1.000. The nulls flow into `results.json`, the CLI table, and the chart aggregation (which takes the mean over active perturbations only). This keeps the catalogue honest: a row can only claim 1.000 if the perturbation actually fired and the pipeline survived it.

## Test and gate structure

Unit tests pin exact strings (including invisible code points written as escapes), fast-check properties cover idempotence and digit-multiset preservation over a fixed alphabet containing all digit systems, both yeh/kaf variants, ZWNJ, bidi marks, and tatweel, and integration tests compare CLI output, bench output, and committed results. The adversarial suite fixes defined outcomes for empty strings, ASCII-only input, marks-only strings, 500-digit runs, and mixed-script text. The gate re-runs everything with floors: 60 passing tests, 85% line and function coverage over `src/` with one honest exemption (the CLI entry, exercised through subprocess tests), and the hygiene scan.
