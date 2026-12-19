# fa-agent-robustness

**What invisible Persian script variation does to LLM agents: measured token tax, eval damage, and a digit-safe normalizer.**

Status: v0.1.0, pre-release, install from source — https://github.com/mahan-fk/fa-agent-robustness

## Why this exists

Persian text reaches production agents in several invisible spellings: a zero-width non-joiner (ZWNJ) present or missing, three different digit systems (Persian, Arabic-Indic, Latin), Arabic yeh/kaf code points standing in for the Persian ones, bidi control marks, and tatweel stretching. Same words, different bytes, different bills.

This repository is an engineering contribution to Persian-language AI infrastructure: **Unicode differences invisible to humans, expensive for agents.** It ships three things built on one measurement base:

- a **library** (`src/core/`): an ordered, idempotent, digit-safe `normalize()`, eight pure perturbations, and four deterministic evals;
- a **CLI** (`fa-agent-robustness` with `tax`, `normalize`, `evals`);
- **benchmark evidence**: committed token-tax and eval tables, reproduced byte-identically by the release gate, which also verifies every README table cell against `bench/results/results.json`.

Every measured claim below comes from `bun run bench` over committed, hand-written Persian fixtures: a 40-sentence corpus, a weather tool schema with 8 tool-argument calls, 10 agent-turn JSONL samples, a PII corpus (10 texts, 10 labeled synthetic spans), and a 12-document retrieval corpus with 8 labeled queries. Nothing is sampled at runtime and no claim about production traffic is made — the corpus strings are synthetic, written by hand for this catalogue.

## A 30-second example

`normalize()` is the repair half of this catalogue. The input below carries four kinds of invisible or near-invisible variation: an RLM bidi mark (U+200F), three tatweel stretches (U+0640), Arabic yeh (U+064A) instead of Persian yeh (U+06CC), and Persian digits `۲۵`:

```ts
import { normalize } from "./src/core/normalize";

const dirty = "\u200Fه\u0640\u0640\u0640وا\u064A تهران ۲۵ درجه است";
const result = normalize(dirty);
if (result.ok) {
  console.log(result.value);
}
```

Captured output:

```text
هوای تهران 25 درجه است
```

One call stripped the bidi mark, removed the stretch, mapped Arabic yeh to Persian yeh, and unified the digits to Latin without changing their values. The same pipeline through the CLI, on the committed sample file `fixtures/sample-input.txt`:

```text
سلام، امروز هوا تهران صاف است
شماره تماس من ۰۹۱۲۳۴۵۶۷۸۹ است
کد ملی من ۰۰۱۲۳۴۵۶۷۸ است
میخواهم وضعیت آبوهوا را ببینم
قیمت کل این سفارش ۱۲۵۰ تومان است
```

```bash
bun src/cli/index.ts normalize fixtures/sample-input.txt
```

```text
سلام، امروز هوا تهران صاف است
شماره تماس من 09123456789 است
کد ملی من 0012345678 است
می‌خواهم وضعیت آب‌وهوا را ببینم
قیمت کل این سفارش 1250 تومان است
```

Note what did **not** happen: the phone number and national ID kept their digits — `09123456789` is still eleven digits with the same values, only in the Latin system.

## Installation

Install from source (Bun; the package is not on npm yet):

```bash
git clone https://github.com/mahan-fk/fa-agent-robustness
cd fa-agent-robustness
bun install --frozen-lockfile
```

Requires Bun 1.3.14 (CI pins it; any recent 1.3.x works). Both tiktoken encodings are bundled in `node_modules` via `js-tiktoken` 1.0.20, so everything runs offline — no downloads at bench time.

## Quick start

```bash
bun run bench                      # compute every published number, print the tables
bun run chart                      # render bench/results/chart.svg (760x520)
bun src/cli/index.ts tax           # the token-tax table
bun src/cli/index.ts evals         # the four-eval table plus null results
bun src/cli/index.ts normalize fixtures/sample-input.txt
bun run gate                       # release gate, ends with: GATE PASSED — all checks green.
```

`tax` prints the tax table for both tokenizers across three corpora. `evals` prints the four-eval table; perturbations that never fire on an eval's corpus print `null` and are listed with reasons below the table. `normalize <file>` prints the normalized text of a file (default rules, Latin digit target).

## Features, with the measured numbers

- **Eight perturbations, applied to clean fixtures.** ZWNJ remove/insert, Arabic yeh/kaf to Persian, Persian digits to Arabic-Indic, all digits to Latin, bidi marks, tatweel. Fixtures stay correct Persian; variants are derived, so every measurement starts from a known-good baseline.
- **Token tax on two offline tokenizers.** Tatweel stretching (`ســـلام`) is the most expensive habit on the sentence corpus: **2.419x** tokens on `o200k_base` and **2.516x** on `cl100k_base`. Bidi marks (RLM/LRM/ALM), invisible in most terminals, cost **2.230x** / **1.802x**.
- **Some variation is cheaper but wrong.** Latin digits cut cost to **0.892x** on `cl100k_base`, and ZWNJ removal cuts it to **0.982x**/**0.984x**. A cost-obsessed pipeline would reward the corrupted text.
- **Task damage and repair, measured.** Tool-argument exact match drops to 0.000 (bidi, tatweel), PII recall to 0.200 (digit switch, bidi), retrieval hit@3 to 0.000 (bidi). After `normalize()`, every active evaluation is restored to 1.000 on this corpus.
- **Null results are committed, not hidden.** On correctly typed Persian, yeh/kaf remapping never changes a byte of the fixtures, so those rows ship as `null` with reasons — and as exactly 1.000 in the tax table, where the tax of an unchanged string is a real measurement.
- **A digit-safe, idempotent normalizer.** Five toggleable rules, verified by fast-check properties: `normalize(x) === normalize(normalize(x))`, and the multiset of digit *values* survives every rule combination across all three digit systems.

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

The corpora are `text` (the 40-sentence corpus), `schema` (the JSON weather tool schema), and `turns` (the agent-turn JSONL lines). The tax is corpus-level: the ratio of total perturbed tokens to total clean tokens over a whole corpus, not a per-sentence maximum. The 1.000 rows for yeh and kaf are not bugs: the fixtures are correctly typed Persian, so those perturbations never change a byte (see the null-results policy below for the eval side of the same decision).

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

The four evals are: `toolArgMatch` (exact-match rate of perturbed tool-argument JSON), `structuredOutput` (JSON validity plus exact shape of perturbed model outputs), `piiRecall` (micro recall of Persian-digit-centric regex detectors for phones, 10-digit national IDs, and emails), and `retrievalHitAtK` (hit@3 on an IDF-weighted bag-of-words ranker). Full definitions live in [BENCHMARKS.md](BENCHMARKS.md).

A per-rule ablation (mean after-score when exactly one normalize rule is enabled) shows why the pipeline is composed rather than cherry-picked:

<details>
<summary>Per-rule ablation table (measured)</summary>

| rule | toolArgMatch | structuredOutput | piiRecall | retrievalHitAtK |
| --- | --- | --- | --- | --- |
| mapArabicChars | 0.325 | 0.667 | 0.600 | 0.575 |
| unifyDigits | 0.525 | 0.667 | 0.867 | 0.625 |
| stripBidi | 0.525 | 0.833 | 0.733 | 0.775 |
| collapseTatweel | 0.525 | 0.833 | 0.600 | 0.725 |
| zwnjCanonical | 0.400 | 0.667 | 0.600 | 0.600 |

</details>

No single rule repairs everything: `stripBidi` and `collapseTatweel` carry the structured-output repair, `unifyDigits` owns PII recall (the detectors are Persian-digit centric), and `zwnjCanonical` alone is weakest because digits and marks still corrupt the other dimensions. Rationale and the full reading are in [DECISIONS.md](DECISIONS.md).

## CLI reference

Captured from `bun src/cli/index.ts --help`:

```text
Usage: fa-agent-robustness [options] [command]

Measured catalogue of what Persian script variation does to agent infrastructure

Options:
  -V, --version     output the version number
  -h, --help        display help for command

Commands:
  tax               Print the token-tax table for both tokenizers
  normalize <file>  Print the normalized content of a text file
  evals             Print the four-eval table with null results
  help [command]    display help for command
```

Exit codes: help and version print and exit 0; usage errors (unknown command or option, missing argument) exit 2; runtime errors (unreadable file) exit 1. The CLI never writes files.

## API

There is no `exports` map yet; import from the source path inside this repository (a package surface is a publishing-time decision).

### normalize

```ts
import { normalize, DEFAULT_NORMALIZE_OPTIONS, NO_NORMALIZE_OPTIONS } from "./src/core/normalize";

const result = normalize(text, options?); // Result<string>
```

`normalize` returns a `Result` — `{ ok: true, value }` or `{ ok: false, error }` — so failures are acknowledged at the call site. An unknown `digitTarget` is rejected, never guessed. Options (all toggleable, defaults shown):

| option | default | effect |
| --- | --- | --- |
| `mapArabicChars` | `true` | map Arabic yeh U+064A and kaf U+0643 to Persian U+06CC and U+06A9 |
| `stripBidi` | `true` | remove RLM, LRM, ALM (U+200E, U+200F, U+061C) |
| `collapseTatweel` | `true` | remove tatweel (U+0640) runs |
| `zwnjCanonical` | `true` | apply the compound map, collapse ZWNJ runs, trim boundary ZWNJ |
| `unifyDigits` | `true` | rewrite all digits into one target system, preserving values |
| `digitTarget` | `"latin"` | `"latin"`, `"persian"`, or `"arabic-indic"` |

### perturbations

```ts
import { PERTURBATIONS } from "./src/core/perturb";

for (const p of PERTURBATIONS) {
  p.id;    // stable row key used by every table
  p.label; // human-readable description
  p.apply; // (text: string) => string, pure and deterministic
}
```

Eight perturbations, in catalogue order: `zwnj-remove`, `zwnj-insert`, `yeh-arabic-to-persian`, `kaf-arabic-to-persian`, `digits-persian-to-arabic-indic`, `digits-to-latin`, `bidi-insert`, `tatweel-insert`.

### token tax

```ts
import { tokenCount, tokenTax, TOKENIZER_NAMES } from "./src/core/tokentax";

tokenCount(text, name?);      // js-tiktoken count, offline
tokenTax(clean, perturbed, name?); // ratio, never NaN
```

`TOKENIZER_NAMES` is `["o200k_base", "cl100k_base"]`; encoders are lazy per-process singletons.

### evals

```ts
import {
  runAllEvals,
  runToolArgMatch,
  runStructuredOutput,
  runPiiRecall,
  runRetrievalHitAtK,
} from "./src/core/evals";

const outcome = runToolArgMatch(); // { before, after, nulls }
```

Each runner returns per-perturbation `before`/`after` scores plus a `nulls` list with a generated reason for every perturbation that never fired on that corpus.

## The normalization policy — and what it deliberately does not touch

`normalize()` is an opinionated pipeline for machine-consumed Persian text. It touches exactly five things: bidi control marks, tatweel runs, Arabic yeh/kaf code points, about twenty ZWNJ compound spellings (in both directions, e.g. `میخواهم` to `می‌خواهم` and `هم‌کار` to `همکار`), and digit systems (value-preserving, single target).

Three normalization habits are genuinely dangerous, and this catalogue is built around avoiding them:

- **Blanket ZWNJ deletion destroys correct morphology.** ZWNJ is lexical content in Persian — it is the difference between `می‌خواهم` (I want) and a broken or differently-meaning string. Removing every U+200C corrupts correctly typed text; `zwnj-remove` exists as a perturbation precisely because systems do this in the wild. The `zwnjCanonical` rule never deletes ZWNJ wholesale — it maps a small compound list both ways, collapses duplicate ZWNJ runs to one, and trims ZWNJ at word boundaries.
- **Bidi-control removal is a policy decision, not a universal truth.** RLM/LRM/ALM can be semantically meaningful in display text. In agent pipelines (JSON tool arguments, retrieval keys, exact matching) they are noise that costs up to 2.230x tokens and zeroes out every exact-match eval, so `stripBidi` defaults on. If you normalize text that humans will read in mixed-direction contexts, turn it off and make your own call.
- **Digit conversion changes data values if done carelessly.** An order ID, a national ID, or a price is data. A normalizer that corrupts the digits while cleaning the script would be worse than no normalizer, which is why digit unification here is *digit-safe*: the multiset of digit values (0–9 counts, order ignored) is preserved across every rule combination and every source digit system, enforced by property tests. `۱۲۳`, `١٢٣`, and `123` unify; no amount is ever lost or re-ordered.

The normalizer also deliberately does not: remove diacritics (out of scope), apply NFKC (it would not unify yeh/kaf anyway — they are distinct letters, not canonically equivalent), rewrite spacing or punctuation, or touch any character class beyond the five listed above.

Normalization is **not** claimed to universally improve model accuracy. What is measured: on this corpus, the five-rule pipeline restores four deterministic infrastructure evals to 1.000. Whether a *model* answers better after normalization is a different experiment that this repository does not run.

## Comparison

Fair and hedged: these are solid tools for what they do; what they do not do, on the pages opened, is measure agent-infrastructure impact.

| tool | scope | measurements on the pages opened |
| --- | --- | --- |
| [hazm](https://github.com/roshan-research/hazm) | Python Persian NLP, active | normalizes ZWNJ/tatweel; no agent-infrastructure impact measurements |
| [parsivar](https://github.com/parsivar/parsivar) | Python Persian NLP | dormant (2024 release, no description) |
| [PyArabic](https://github.com/linuxscout/pyarabic) | Python | Arabic-scoped |
| [@persian-tools/persian-tools](https://github.com/persian-tools/persian-tools) | JS/TS, active | digit conversion and ZWNJ utilities, no measured impact tables |
| plain NFKC ([UAX #15](https://unicode.org/reports/tr15/)) | any script | does not unify Arabic yeh (U+064A) with Persian yeh (U+06CC) or the kafs — distinct letters, not canonically equivalent |

Measured token/eval impact tables for Persian script variants on agent infrastructure were not found in the searches performed (Dec 2026). Petrov et al. 2023 document up to 15x cross-language tokenizer length disparity, but that is between languages, not between Persian script variants.

## Testing strategy

101 tests across 9 files (captured 2026-12-18):

```text
 101 pass
 0 fail
 1347 expect() calls
Ran 101 tests across 9 files.
```

(The duration line is omitted from the captured transcript: run time is machine-load dependent, and the counts are the stable part.)

- **Unit tests pin exact strings**, including invisible code points written as explicit escapes rather than eyeballed.
- **fast-check properties** cover idempotence and digit-multiset preservation over a fixed alphabet containing all three digit systems, both yeh/kaf variants, ZWNJ, bidi marks, and tatweel.
- **Integration tests** assert that CLI output, bench output, and committed `results.json` agree cell by cell.
- **Adversarial tests** fix outcomes for empty strings, ASCII-only input, marks-only strings, 500-digit runs, and mixed-script text.

The release gate re-runs everything with floors: 60 passing tests, 85% line and function coverage over `src/` (measured: 97.4% lines, 98.8% functions, with one stated exemption — the CLI entry, exercised through subprocess tests), the property suites, bench reproducibility, README verification, and chart validation.

## Benchmark methodology

- **Token tax** is `tokenCount(perturbed) / tokenCount(clean)` per tokenizer (`o200k_base`, `cl100k_base`) on three corpora: `text` (40 sentences joined with newlines), `schema` (the JSON weather tool schema), and `agentTurns` (the JSONL lines). Empty input on either side yields 1; the guard never returns NaN.
- **Evals** are deterministic: no model calls, no randomness, fixed iteration order, deterministic tie-breaking in the retrieval ranker. `before` is the perturbed input scored as-is; `after` is the same input scored after the default pipeline (for `piiRecall`, digits unify to Persian to match the detectors).
- **Environment**: offline, two tokenizers only, Bun 1.3.14 on `ubuntu-latest` and `macos-latest` in CI (see [.github/workflows/ci.yml](.github/workflows/ci.yml)). The `env` block in `results.json` records only `bunVersion` and `platform` — provenance, no timestamps — so the measurement payload is byte-stable across runs on the same toolchain.
- **Reproduce**: `bun install --frozen-lockfile`, then `bun run bench`, then `bun run gate`, which re-runs bench twice and requires the payload to deep-equal the committed results. Final lines of a captured gate run:

```text
[PASS] bun test floor (60): 101 pass, 0 fail (floor 60)
[PASS] property suites (idempotence, no-digit-loss): 2 pass, 0 fail
[PASS] coverage (85% lines + funcs): lines 97.4%, funcs 98.8%, exempt: src/cli/index.ts
[PASS] bench reproducibility (payload deep-equal, env keys only): two re-runs identical to committed results
[PASS] README tables match bench results: all cells verified against results.json
[PASS] token-tax completeness (zero NaN, both tokenizers): 48 tax cells + 16 medians all finite
[PASS] chart valid (760x520 SVG): well-formed, escaped, correct size
GATE PASSED — all checks green.
```

Full method details: [BENCHMARKS.md](BENCHMARKS.md). Architecture and data flow: [docs/architecture.md](docs/architecture.md). Design rationale: [DECISIONS.md](DECISIONS.md). Failure catalogue: [FAILURES.md](FAILURES.md).

## How the pieces connect

One measurement base, three consumers (bench, CLI, docs), one verifier (gate):

```mermaid
flowchart LR
    F["fixtures/ (committed Persian corpora)"] --> P["8 perturbations (pure functions)"]
    P --> T["token tax (js-tiktoken, offline)"]
    P --> E["4 deterministic evals (before / after normalize)"]
    N["normalize() (5 ordered rules)"] --> E
    T --> R["bench/results/results.json + results.csv"]
    E --> R
    R --> C["chart.svg (bench/chart.ts)"]
    R --> M["README tables"]
    R --> L["CLI output (tax / evals)"]
    G["release gate (scripts/gate.ts)"] -->|"re-runs bench twice, verifies every README cell"| R
```

## What this does not do

- Does not claim normalization universally improves model accuracy; only infrastructure evals on this corpus are measured.
- Does not ship a production Persian normalizer; the compound map is small and fixture-tuned (see [LIMITATIONS.md](LIMITATIONS.md)).
- Does not measure any tokenizer beyond `o200k_base` and `cl100k_base`, and does not call any vendor API.
- Does not promise the ratios transfer to your domain: the corpus is small, single-register, and synthetic.
- Does not add badges, user counts, or any claim this repository has users. It does not.

## Limitations

Summarized here; the full list with reasoning is [LIMITATIONS.md](LIMITATIONS.md):

- **Two tokenizers only**, both through one JavaScript implementation (js-tiktoken). Vendor tokenizers drift; treat these as two encodings, not a universal law.
- **Null results exist and stay**: yeh/kaf remapping measured no benefit on this corpus (the fixtures are correctly typed), and ZWNJ insertion is inactive for two evals.
- **No semantic equivalence judgment**: the evals check infrastructure invariants (JSON shape, exact match, detector recall, ranking), not meaning.
- Small, single-domain, synthetic fixtures; regex PII detectors, not models; a toy retrieval ranker; corpus-level (not per-sentence) tax.

## Contributing

Bug reports and fixes welcome via issues and pull requests at https://github.com/mahan-fk/fa-agent-robustness. The bar for changes that touch measurements: run `bun run gate` and keep it green; do not edit `bench/results/results.json` by hand — regenerate it with `bun run bench`. New perturbations or evals must follow the null-results policy (a perturbation that never fires on a corpus yields `null` with a reason, never a vacuous 1.000).

## License

MIT — [LICENSE](LICENSE). Copyright (c) 2026 Mahan.

## References

- Petrov et al., *Language Model Tokenizers Introduce Unfairness Between Languages* (2023) — up to 15x tokenizer length disparity across languages, not Persian-variant-specific: <https://arxiv.org/abs/2305.15425>
- Ghassabi et al., *Gaokerena* (2026) — Persian corpus statistics (19–96 ZWNJ per 1,000 words; 7% yeh/kaf variants; 14% mixed digits) under different tokenizers: <https://arxiv.org/abs/2608.00932>
- *Orthographic Robustness of Persian Named Entity Recognition Models*, AbjadNLP 2026 — ZWNJ/yeh-kaf normalization had no effect on F1, a precedent for committed null results: <https://aclanthology.org/2026.abjadnlp-1.14/>
- MAPS, a multilingual agent benchmark — Persian is not among its languages: <https://arxiv.org/abs/2608.03735>
- litellm issue #23218 — tiktoken downloads crash-loop air-gapped deployments, validating this repo's offline design: <https://github.com/BerriAI/litellm/issues/23218>
- claude-code issue #100250 — Persian text silently dropped by English-tuned filters: <https://github.com/anthropics/claude-code/issues/100250>
- Boucher and Anderson, *Trojan Source* (USENIX Security 2023) — bidi-control attacks are source-code-scoped; this repo measures their effect on agent payloads instead: <https://trojansource.codes/>
