# RELEASE_CHECKLIST.md — fa-agent-robustness

Pre-publication checklist. Items marked AUTHOR need a decision only the repository owner can make.

## 1. Pre-publish repository state (verified 2026-12-18)

- [x] `bun test`: 101 pass / 0 fail / 1,347 expect() calls, 9 files
- [x] `bun run gate`: all checks green, including README tables verified against `bench/results/results.json` (re-run after the README revision; the measured table cells are byte-identical to the version that passed)
- [x] Git: 7 commits, tag `v0.1.0`, clean working tree at packaging time
- [x] LICENSE: MIT file added at campaign packaging, `Copyright (c) 2026 Mahan` (matches the other five repositories) — holder line confirmed by the author (2026-12-19); package.json already declares MIT
- [x] SECURITY.md, CHANGELOG.md, DECISIONS.md, LIMITATIONS.md, FAILURES.md, BENCHMARKS.md, docs/architecture.md present
- [x] README contains no universal-improvement claim; the null-results policy is stated in three places (features, tables, limitations)

## 2. Repository description and topics (paste-ready)

Description (159 chars):

```
Measured catalogue of Persian script variation in agent infrastructure: token tax on two offline tokenizers, four deterministic evals, digit-safe normalize().
```

Topics (10):

```
persian  nlp  unicode-normalization  tokenization  llm-agents  multilingual  farsi  typescript  bun  developer-tools
```

## 3. Repository-URL check (already applied 2026-12-19)

All `[GITHUB_REPOSITORY_URL]` placeholders in this repository were replaced with `https://github.com/mahan-fk/fa-agent-robustness`. Verify before pushing (expect no output):

```bash
grep -rn "GITHUB_REPOSITORY_URL" README.md LINKEDIN_POST.md RELEASE_CHECKLIST.md   # no matches expected
```

## 4. After first push

- [ ] Push, then watch the first CI run (`.github/workflows/ci.yml`, ubuntu + macos, Bun 1.3.14, fully offline).
- [ ] After the first green run, add the CI badge to the README status line:

```markdown
[![CI](https://github.com/mahan-fk/fa-agent-robustness/actions/workflows/ci.yml/badge.svg)](https://github.com/mahan-fk/fa-agent-robustness/actions/workflows/ci.yml)
```

- [ ] Verify the workflow filename in the Actions URL before pasting.
- [ ] Optional npm publish (deferred by the author, 2026-12-19; README documents source-path imports, no `exports` map).

## 5. Release v0.1.0

Tag exists locally and ships in the pushed history. GitHub release:

- Title: `v0.1.0 — the measured Persian script tax`
- Notes draft (paste-ready):

```
First tagged release.

- Eight perturbations measured on two offline tokenizers (o200k_base, cl100k_base, js-tiktoken 1.0.20): tatweel 2.419x/2.516x, bidi 2.230x/1.802x, digits 0.939x/0.892x, with the full 8x8 table committed.
- Four deterministic evals (tool-arg match, structured output, PII recall, retrieval hit@3) with damage and repair measurements; normalize() restores every active eval to 1.000 on this corpus.
- Digit-safe, idempotent normalize(): fast-check properties for idempotence and digit-multiset preservation.
- Null results committed (yeh/kaf on correctly typed Persian), with reasons.
- 101 tests, 10-check release gate green, README tables verified cell-by-cell against bench results.
```

## 6. Security and hygiene

- [x] SECURITY.md present (trust model: input files are data; everything offline)
- [ ] Run `git log -p | grep -iE "api[_-]?key|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{36}|github_pat_|sk-[A-Za-z0-9]{20}|PRIVATE KEY|Bearer [A-Za-z0-9._-]{20}" | head` once before pushing (expected: no hits; `tokenCount`/`tokenTax` are function names, not credentials)
- [x] .gitignore excludes node_modules; no local paths in committed files
- [x] Actions permissions: read-only contents; no secrets, no network required (verified in ci.yml)

## 7. Manual verification (fresh clone)

```bash
git clone https://github.com/mahan-fk/fa-agent-robustness && cd fa-agent-robustness
bun install --frozen-lockfile
bun test                                   # expect: 101 pass, 0 fail
bun run gate                               # expect: GATE PASSED (README cells verified)
bun src/cli/index.ts tax                    # expect: the 8-row token-tax table, both tokenizers
bun src/cli/index.ts normalize fixtures/sample-input.txt   # Persian digits unified to Latin, values unchanged
```

Then open the README on github.com and check: the two measured tables render without overflow on mobile (they are wide; the `<details>` ablation block collapses), the Mermaid dataflow diagram renders, the Persian strings display correctly, and every relative link resolves.

## 8. LinkedIn launch

This repository is post #5 in the campaign order, the closer (see the campaign PUBLICATION_PLAN). The final post is `LINKEDIN_POST.md` in this repo (the repository URL is already in the post body); do one human editorial pass, and keep the two reserved reply facts (litellm #23218 air-gap crash loop; claude-code #100250 Persian text silently dropped) for comments. This is also the post that connects the campaign to Persian-language engineering communities; consider adding the Persian normalize example as a first-comment visual after the link.
