# Benchmarks

## Method

Every number is computed by `bun run bench` from the committed fixtures in `fixtures/`; nothing is hand-entered and nothing is sampled. The perturbation engine applies each of the eight perturbations to a corpus, and the measurements are taken against the clean corpus.

**Token tax** is `tokenCount(perturbed) / tokenCount(clean)` per tokenizer (`o200k_base`, `cl100k_base`) on three corpora: `text` (the 40-sentence corpus joined with newlines), `schema` (the JSON weather tool schema), and `agentTurns` (the JSONL lines of the agent-turn samples). Empty input on either side yields 1, and the guard never returns NaN. The median columns are the median over the three corpora per tokenizer.

**toolArgMatch**: exact-match rate over 8 clean tool-argument calls. A perturbed call matches when it still parses and `JSON.stringify(JSON.parse(perturbed))` equals the clean JSON. The `after` column normalizes both sides with the default pipeline (Latin digit target).

**structuredOutput**: rate over 5 committed assistant outputs that are both valid JSON and exactly the shape `{reply, sentiment, city?}` with a sentiment enum and a Persian-letters-only city. Marks or tatweel inside the city value fail the shape check, which is the point.

**piiRecall**: micro recall over 10 labeled synthetic spans (5 phones, 3 national IDs, 2 emails). The detectors are regexes written for canonical Persian digits. A span counts as found when a detector of the same type returns a value equal after digit unification. The `after` column normalizes to Persian digits, matching the detectors.

**retrievalHitAtK**: hit@3 over 8 labeled queries against 12 documents, scored by IDF-weighted bag-of-words overlap, deterministic tie-break by document id. The `after` column normalizes both queries and documents with the default pipeline.

**Ablation**: for each normalize rule, the mean after-score across active perturbations with only that rule enabled. For the PII eval, the digit target stays Persian.

## Reproduce

```bash
bun install --frozen-lockfile
bun run bench     # prints the tables; writes bench/results/results.json and results.csv
bun run chart     # renders bench/results/chart.svg from the committed results
bun run gate      # re-runs bench twice, verifies README tables cell by cell
```

The environment block in `results.json` records only `bunVersion` and `platform` (no dates), so repeated runs on the same toolchain produce byte-identical files. CI repeats the whole sequence on ubuntu-latest and macos-latest with Bun 1.3.14.
