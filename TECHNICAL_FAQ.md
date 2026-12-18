# TECHNICAL_FAQ.md — fa-agent-robustness

Anticipated technical questions, answered from the implementation. Interview-grade: every answer names where the claim lives.

## Why not just delete every ZWNJ?

Because ZWNJ is lexical content in Persian. It is the difference between می‌خواهم (I want) and a broken or differently-meaning string; blanket deletion corrupts correctly typed text, and `zwnj-remove` exists as a perturbation precisely because systems do this in the wild. The `zwnjCanonical` rule never deletes ZWNJ wholesale: it maps about twenty compound spellings in both directions (میخواهم to می‌خواهم and هم‌کار to همکار), collapses duplicate ZWNJ runs to one, and trims ZWNJ at word boundaries. The scope is deliberately small (LIMITATIONS.md: fixture-tuned, a production normalizer needs a lexicon-backed pass).

## What does digit-safe mean, exactly?

That the multiset of digit values (the count of each value 0-9, order ignored) is preserved across every rule combination and every source digit system: ۱۲۳, ١٢٣, and 123 unify to the same values. No amount is ever lost, reordered, or re-valued. This is enforced by fast-check property suites over an alphabet containing all three digit systems, not by spot tests. The reason is in the README's policy section: an order ID, a national ID, or a price is data, and a normalizer that corrupts digits while cleaning the script is worse than no normalizer.

## Why does idempotence matter, and how is it guaranteed?

`normalize(x) === normalize(normalize(x))` is asserted as a fast-check property. It matters because real pipelines normalize more than once (ingestion, then tool-call construction, then logging); a normalizer that keeps changing the text on reapplication would drift under its own repeated use. The rule ordering and the digit-target validation (`"latin" | "persian" | "arabic-indic"`, unknown values rejected, never guessed) are what make the fixed point reachable.

## Yeh/kaf normalization showed no benefit. Why keep the null rows?

Because the corpus fixtures are correctly typed Persian: those code points simply do not appear, so the perturbation changes nothing, and an eval score over an unchanged corpus is vacuous. Reporting 1.000 would fabricate a survived claim about a case never exercised. The rows ship as `null` with generated reasons, committed in `results.json`. The tax side of the same decision is different and deliberate: the tax of an unchanged string is a real measurement, exactly 1.000. There is published precedent for the null: an AbjadNLP 2026 Persian NER study found ZWNJ/yeh-kaf normalization had no effect on F1.

## What does a 2.4x token multiplier mean for a real bill?

Tatweel stretching (ســـلام) is the most expensive habit on the sentence corpus: 2.419x tokens on `o200k_base`, 2.516x on `cl100k_base`, measured as a corpus-level ratio (total perturbed tokens / total clean tokens over the whole corpus). For a prompt-heavy workload, that is the multiplier on the billed input side. Two caveats stated with the number: it is corpus-level, so the per-sentence maximum can exceed it, and it is two specific encodings, not a universal law.

## Why only two tokenizers, and why offline?

Two encodings (`o200k_base`, `cl100k_base`) are what js-tiktoken 1.0.20 bundles, and measuring offline is what makes the catalogue reproducible: same package version, same rank tables, byte-identical artifacts, no network. There is a concrete production reason too: tiktoken downloads have crash-looped air-gapped deployments (litellm #23218). The trade-off is stated in LIMITATIONS.md: vendor tokenizers drift, so treat these as two encodings, not a law.

## Why is bidi-control removal on by default? Is it always safe?

In agent pipelines (JSON tool arguments, retrieval keys, exact matching) RLM/LRM/ALM are noise: they cost up to 2.230x tokens and zero out every exact-match eval on this corpus. So `stripBidi` defaults on for machine-consumed text. It is not a universal truth: in mixed-direction display text those marks can be semantically meaningful. The rule is toggleable, and the README's policy section says to turn it off and make your own call if humans will read the output.

## What does normalize() deliberately not touch?

Diacritics (out of scope), NFKC (it would not unify yeh/kaf anyway; they are distinct letters, not canonically equivalent), spacing, punctuation, and every character class beyond the five rules (bidi marks, tatweel runs, Arabic yeh/kaf, the ZWNJ compound list, digit systems). The refusal list is as much the contract as the rule list.

## Doesn't hazm (or NFKC, or persian-tools) already do this?

They normalize; they do not measure. hazm is an active Persian NLP library that normalizes ZWNJ/tatweel; `@persian-tools/persian-tools` does digit conversion and ZWNJ utilities; plain NFKC does not unify Arabic yeh with Persian yeh or the kafs (distinct letters). On the pages opened, none of them publish measured token-inflation or eval-damage tables for agent infrastructure, which is this repository's contribution: the numbers, the null results, and the digit-safety properties. The comparison is in the README with links, hedged as "not found in the searches performed (Dec 2026)".

## Is this a production Persian normalizer?

No, and it says so: the compound map is small and fixture-tuned, the corpora are small and single-register, and the retrieval ranker is a toy. What is production-grade in it is the measurement discipline (byte-reproducible bench, gate-verified README cells), the property contracts (idempotence, digit safety), and the null-results policy. The README frames it as a catalogue with a reference repair implementation, not a drop-in library.

## How do I add a new perturbation or eval?

Add a pure `(id, label, apply)` record to `PERTURBATIONS` (the array order is the catalogue order used by every table, the CSV, and the chart), then regenerate `results.json` with `bun run bench` (never hand-edit it) and run `bun run gate`, which re-verifies every README cell. A perturbation that never fires on an eval's corpus must yield `null` with a reason, never a vacuous 1.000 (the contributing section calls this out as the bar).

## What went wrong during development?

FAILURES.md records the one engineering failure: the first `zwnj-insert` implementation interpolated a character-range constant into a regex without the surrounding brackets, so the "class" matched a literal string of escape characters, the perturbation silently became a no-op, and the first bench printed tax 1.000 everywhere. It was caught by refusing to accept an all-1.000 row, and locked in with unit tests that write every invisible code point as an explicit escape. The lesson is encoded in the suite: invisible-character code needs escape-literal tests, not eyeballing.
