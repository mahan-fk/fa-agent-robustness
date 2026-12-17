# Limitations

**No live tokenizers.** All token counts come from `js-tiktoken` 1.0.20, the offline JavaScript port of tiktoken, with its bundled `o200k_base` and `cl100k_base` rank tables. We did not call any vendor API. Vendor tokenizers drift, and a different provider's tokenizer may tax these perturbations differently; treat the two encodings measured here as exactly that, two encodings.

**PII detectors are regexes, not models.** The `piiRecall` eval uses hand-written regular expressions: Persian-digit phones of the form `۰۹...` (with optional `+۹۸`/`۰۰۹۸` prefixes), exactly-10-digit national IDs with boundary guards, and a standard email pattern. Real detectors also use context, checksums, and models. The regexes are intentionally Persian-digit centric, because that is the common production setup we are measuring the brittleness of.

**Small, single-domain fixtures.** The corpora are hand-written and deliberately compact: 40 sentences, one tool schema with 8 calls, 10 agent turns, 10 PII texts with 10 spans, 12 retrieval documents with 8 queries. All of it is one register (everyday support, weather, orders, addresses). The numbers are exact for this corpus and directional for Persian text at large; they are not a claim about every domain or dialect.

**The ZWNJ compound map is small and fixture-tuned.** `zwnjCanonical` maps about twenty common compounds (`میخواهم` to `می‌خواهم`, `آبوهوا` to `آب‌وهوا`, the reverse direction for `هم‌کار`). A production normalizer needs a lexicon-backed pass; ours proves the mechanism and the idempotence contract, not broad coverage.

**Corpus-level token tax.** The tax is computed on three concatenated corpora (sentences, schema, agent-turns), not per-sentence distributions. Per-sentence medians would be noisier and the corpus-level ratio is the honest aggregate for a cost claim; just be aware the max per-sentence ratio can exceed the corpus ratio.

**Retrieval is a toy ranker.** hit@3 uses IDF-weighted bag-of-words overlap with deterministic id tie-breaking. Real retrieval stacks (embeddings, BM25, rerankers) will break differently. The eval measures script sensitivity of the *tokenization layer*, not ranker quality.

**Two encodings, one JavaScript implementation.** We compare `o200k_base` and `cl100k_base`, both through the same js-tiktoken implementation. A C++ tiktoken or a vendor API could differ in edge cases (though the BPE tables are identical by construction).
