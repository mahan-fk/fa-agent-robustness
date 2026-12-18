# LinkedIn post — fa-agent-robustness (FINAL)

Angle: Unicode differences that are invisible to humans and expensive for agents. Published as-is after one human editorial pass by the author, per campaign rule.

## Post

An invisible Unicode mark in my Persian test corpus: 2.2x more tokens, and tool-argument accuracy drops from 1.000 to 0.000.

Persian text reaches agents in several invisible spellings: a zero-width non-joiner present or missing, three different digit systems, Arabic yeh and kaf standing in for the Persian ones, bidi control marks, tatweel stretching. Same words to a human. Different bytes, different bills.

So I measured what each variant actually does to agent infrastructure, on two offline tokenizers (o200k_base, cl100k_base) and four deterministic evals:

- Tatweel stretching: 2.419x / 2.516x tokens.
- Bidi marks: 2.230x / 1.802x tokens, and tool-argument match, structured output, and retrieval hit@3 all collapse to 0.000.
- Latin digits are cheaper (0.892x). A cost-obsessed pipeline would reward the corrupted text while PII recall falls to 0.200.

The repair half is a digit-safe, idempotent normalize(): after it, every active evaluation on this corpus returns to 1.000, and property tests prove digit values never change.

Two things I refused to do: blanket-delete ZWNJ (it is lexical content in Persian, the difference between words, not a typo), and hide null results. Yeh/kaf remapping measured no change on correctly typed text, so those rows ship as null with reasons, not as a fake 1.000.

Honest limitation: two tokenizers, a synthetic corpus, and no claim that normalization improves model accuracy. Only infrastructure evals are measured.

Repo: [GITHUB_REPOSITORY_URL]

Run the token tax yourself: bun src/cli/index.ts tax

#PersianNLP #Tokenization

---

## Posting notes (not part of the post)

- Hook rationale: first-person declaration with a hard, checkable number pair (2.2x tokens, 1.000 to 0.000) inside the mobile fold; "invisible" carries the curiosity gap. No question opener, no "you"-addressed phrasing, no bait.
- Character count of the post body: 1579 characters (measured by the campaign verification script after the QA revision), within the 1,200–2,000 target band.
- Hashtags: two narrow ones (#PersianNLP, #Tokenization); the copy carries the searchable keywords (Persian, Unicode, tokenization, agents).
- Banned-phrase check: no "excited/thrilled", no "game changer", "revolutionary", "cutting-edge", "seamless", "next-generation"; no invented anecdotes; every number is reproducible from committed fixtures via `bun run bench`.
- First-comment fallback (if reach is weak or the link moves to a comment): "Repo: [GITHUB_REPOSITORY_URL] — normalize() example, one line: the string with a bidi mark, three tatweels, Arabic yeh, and Persian digits becomes هوای تهران 25 درجه است."
- Reserved fact 1 (for replies asking "why not just call the API?"): litellm issue #23218 documents tiktoken downloads crash-looping air-gapped deployments; both encodings here are bundled offline via js-tiktoken 1.0.20, so the catalogue reproduces without network access.
- Reserved fact 2 (for replies asking "does this matter outside cost?"): claude-code issue #100250 documents Persian text silently dropped by English-tuned filters. The measured failure modes (exact-match and retrieval falling to 0.000) are the same class of problem.
- Link placement: repo link in the post body (personal profile).
