# fixtures — pinned test corpora

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Revision       | 1.22 |
> | Change History | 1.22 (2026-09-28): T-P2-09 — the TSIR goldens gain their Lean twins: `lean/TsLeanCorpus/` holds one namespace-wrapped Lean file per apps module (translated from the goldens through `@ts-lean/translate`'s `translateProgram`), and `scripts/gen-corpus-lean.mjs --check` (merge-gate 28, check-step 74) byte-compares regeneration against the committed corpus. The lake-build gate (check-step 75) is deferred: the emitted modules reference facade functions and externals that do not exist yet — the frontier is recorded in `.plan/reports/P2-corpus-frontier.md` with one follow-up class each. |
> | Change History | 1.21 (2026-09-28):