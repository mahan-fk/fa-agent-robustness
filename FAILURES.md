# Failures

This is the catalogue of failure modes the measurements expose, plus one engineering failure caught during development. All numbers are from `bun run bench` over the committed fixtures.

**Bidi marks zero out infrastructure silently.** Inserting invisible RLM/LRM/ALM characters drops tool-argument exact match to 0.000, structured-output shape validity to 0.000, and retrieval hit@3 to 0.000. The marks are invisible in most terminals and editors, so the JSON looks fine while every downstream consumer fails. The same input costs 2.230x more tokens on `o200k_base`.

**Tatweel is the most expensive corruption.** Stretching words with `ـ` triples the token bill in the worst case (2.419x on `o200k_base`, 2.516x on `cl100k_base` for the sentence corpus) and simultaneously breaks the tool-argument and structured-output evals to 0.000. Retrieval survives at 0.250 only because tie-breaking by document id happens to keep some relevant documents in the top three when every score collapses to zero; that is luck, not robustness.

**Cheaper tokens can mean broken text.** Digits converted to Latin cut cost to 0.892x on `cl100k_base`, and ZWNJ removal cuts it to 0.982x. A cost-only optimization would prefer the corrupted variants. The same digit switch drops PII recall to 0.200, because the Persian-digit phone and national-ID regexes no longer match, and tool-argument exact match to 0.500.

**Null results were a decision, not an accident.** On correctly typed Persian, the yeh/kaf remaps and (for two of the four corpora) ZWNJ insertion change nothing. Reporting 1.000 would have been a false claim of survival; those cells are committed as `null` with reasons.

**The development failure this repo recorded.** The first implementation of `zwnj-insert` interpolated a character-range constant into a regex without the surrounding brackets, so the "class" matched a literal string of escape characters. The perturbation silently became a no-op and the first bench run showed tax 1.000 everywhere. The bug was caught by refusing to accept an all-1.000 row, fixed, and locked in with exact-string unit tests that write every invisible code point as an explicit escape. Lesson encoded into the suite: invisible-character code needs escape-literal tests, not eyeballing.
