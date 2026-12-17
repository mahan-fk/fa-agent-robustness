# Security

**No network access.** Nothing in this repository makes a network call: both tiktoken encodings load offline from `node_modules` (js-tiktoken 1.0.20 ships its rank tables), the CLI only reads local files, and the bench and gate are pure local computations. The package manifest declares two runtime dependencies (`commander`, `js-tiktoken`) and nothing that fetches. CI installs with a frozen lockfile, so the dependency tree is pinned and auditable.

**No real personal data.** Every PII fixture is synthetic: phone numbers and 10-digit national IDs are fabricated digit strings, and email addresses use the reserved `example.com` and `example.org` domains. The PII corpus exists to measure detector recall, not to store identifiers. Do not add real contact data to this repo.

**Untrusted input handling.** The perturbation engine, normalizer, and evals treat all input as data. The CLI's `normalize` command reads a file path from the argument, reports unreadable files as a typed error, and never writes. Fixtures are committed content, reviewed like code; the hygiene scan in the release gate checks every tracked text file for unfinished-work markers before anything ships.

**No secrets.** There are no tokens, keys, or credentials in the code, the fixtures, or the bench artifacts, and the gate's reproducibility check ensures `results.json` contains only measurements plus the two provenance fields (`bunVersion`, `platform`).
