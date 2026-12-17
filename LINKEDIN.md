# LinkedIn post package

## Hook (measured before writing)

Template: "The same Persian sentence can cost 3x more tokens depending on which characters your user typed."
Measured maximum from `bench/results/results.json`: tatweel-insert on the sentence corpus costs **2.516x** on `cl100k_base` (2.419x on `o200k_base`). The post therefore uses the real number: **2.5x**.

## Post (first person, 251 words)

The same Persian sentence can cost 2.5x more tokens depending on which characters your user typed. Same words. Same meaning. Different bytes.

Persian arrives at production agents in several invisible spellings: the zero-width non-joiner present or missing, three different digit systems, Arabic yeh and kaf standing in for the Persian ones, bidi control marks, and tatweel stretching. So I built a small bench and measured it instead of guessing.

Eight perturbations, hand-written Persian fixtures, two offline tokenizers, four deterministic evals. The results:

- Tatweel stretching is the most expensive habit: 2.419x tokens on o200k_base, 2.516x on cl100k_base.
- Bidi control marks, invisible in most terminals, cost 2.230x and 1.802x respectively.
- The trap: some corruption is cheaper. Latin digits cut cost to 0.892x on cl100k_base, and dropping ZWNJ saves a little too. A cost-only optimization would reward the corrupted text.
- Damage is task-specific: tool-argument exact match fell to 0.000, PII detector recall to 0.200, retrieval hit@3 to 0.000.
- A five-rule normalizer restored every active evaluation to 1.000.

I also committed the null results with reasons: on correctly typed Persian, the yeh/kaf remaps change nothing, and I would rather publish a documented null than a fake 1.000.

Every number is reproducible from the committed fixtures, and the release gate re-verifies the README tables cell by cell.

## First comment

Repo (swap in the final URL): [REPO_URL]

```
git clone <REPO_URL> && cd fa-agent-robustness
bun install --frozen-lockfile
bun run bench     # prints every table, writes bench/results/results.json
bun run gate      # ends with: GATE PASSED — all checks green.
```

## Visual spec

Use `bench/results/chart.svg` (760x520, rendered by `bun run chart`), panel 1: token-tax bars per perturbation for both tokenizers on the sentence corpus, with a dashed 1.00 baseline. That panel is the post image. tatweel (2.42x blue / 2.52x red) and bidi (2.23x / 1.80x) towers over everything else; the two 1.00-null rows tell the honest part of the story. If a PNG is needed, convert at 2x scale.

## Timing plan

Post Tuesday or Wednesday, 08:00-10:00 in the target audience's timezone (developer feeds peak early morning; Iranian diaspora tech audience skews CET/IRST morning and Gulf business hours). Pin the comment with the repo URL within the first five minutes so early engagement sees it. Follow-up post with panel 2 (before/after normalize bars) three days later.

## Metrics

- Impressions and engagement rate (target: above 4% for a text-plus-image technical post).
- Clicks to the repository, and clones/stars in the 48 hours after posting.
- Comments asking for other languages or tokenizers (measure demand for a follow-up).
- Profile visits and follows attributed to the post.
