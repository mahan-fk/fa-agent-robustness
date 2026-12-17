# Decisions

## js-tiktoken offline, pinned at 1.0.20

We measure with `js-tiktoken` (the pure-JavaScript port of tiktoken) instead of a live tokenizer API. Two reasons: a catalogue that claims reproducibility cannot depend on a network service, and both encodings we care about (`o200k_base`, the GPT-4o family tokenizer, and `cl100k_base`, the GPT-4 family tokenizer) ship their rank tables inside the package. The trade-off is stated in LIMITATIONS.md: these are the bundled BPE tables, not a guarantee about any specific vendor endpoint. The exact version is pinned (1.0.20) and the encoders are lazy per-process singletons, so the first tax computation pays the load cost and nothing else does.

## Perturbation engine design

Eight perturbations, each a pure `(id, label, apply)` record in one ordered array. The order is the catalogue order and is used by every table, the CSV, and the chart, so rows can never drift between artifacts. Three deliberate design choices:

- Fixtures stay correct Persian; variants are derived. A perturbation engine that measured dirty fixtures would have no baseline.
- `zwnj-insert` only inserts at morpheme boundaries (the `می/نمی/بی/هم` prefixes and `ها/های/تر/ترین` suffixes), because "between valid Persian word parts" is the only defensible definition of this variant. It still over-applies to words like `میدان` (square), which becomes `می‌دان`; that over-application is realistic user behavior and is documented rather than special-cased.
- `bidi-insert` places RLM/LRM around Persian letter runs and ALM after the first digit of a digit run, mirroring how naive editors and copy-paste actually insert these marks.

## Null results are committed, not hidden

When a perturbation never fires on an eval's corpus, the score is `null` with a generated reason, and it is committed in `results.json`, printed by the CLI, and listed in the README table. The alternative, reporting 1.000, would fabricate a "survived" claim about a case that was never exercised. This is why yeh/kaf rows are `null` in all four evals and 1.000 in the tax table: the tax of an unchanged string is a real measurement (exactly 1.000), while an eval score over an unchanged corpus is vacuous. ZWNJ insertion is `null` for `toolArgMatch` (no closed compounds in the tool-argument corpus) and for `retrievalHitAtK` (the queries are already canonical), but active for `structuredOutput` and `piiRecall`.

## Per-rule ablations (measured)

The ablation table is the mean after-score when exactly one normalize rule is enabled and the others are off (for `piiRecall` the digit target stays Persian to match the detectors):

| rule | toolArgMatch | structuredOutput | piiRecall | retrievalHitAtK |
| --- | --- | --- | --- | --- |
| mapArabicChars | 0.325 | 0.667 | 0.600 | 0.575 |
| unifyDigits | 0.525 | 0.667 | 0.867 | 0.625 |
| stripBidi | 0.525 | 0.833 | 0.733 | 0.775 |
| collapseTatweel | 0.525 | 0.833 | 0.600 | 0.725 |
| zwnjCanonical | 0.400 | 0.667 | 0.600 | 0.600 |

Read: no single rule repairs everything, and each rule owns a different failure. `stripBidi` and `collapseTatweel` carry the structured-output repair (0.833 each, because bidi marks and tatweel are exactly what break the city shape check); `unifyDigits` owns PII recall (0.867, because the detectors are Persian-digit centric); `zwnjCanonical` alone is weakest overall because digits and marks still corrupt the other dimensions. The full five-rule pipeline reaches 1.000 on every active evaluation, which is the argument for a composed normalizer rather than a cherry-picked rule.

## Reproducibility contract over env data

The gate re-runs `bun run bench` twice and requires the measurement payload to deep-equal the committed `results.json`. The `env` block (`bunVersion`, `platform`) is provenance, not payload: CI runs the same gate on ubuntu and macOS, and a strict whole-file comparison would fail on one of the two platforms for no measurement reason. Dropping dates entirely (not just ignoring them) also means the artifact is byte-stable across runs.

## Coverage exemption, stated

`src/cli/index.ts` is exempt from the coverage floor with reason: it is exercised through subprocess CLI tests (exit codes, stdout tables), which the profiler cannot see. Everything else under `src/` must be imported and covered by the suite, and a source file that tests never load fails the gate rather than silently counting as covered.
