---
id: T-P2-109
title: "Committed equivalence register .plan/mutation-equivalents.json, keyed by mutant key, commit and enclosing-function source hash"
phase: P2
lane: process
status: review
owner: wf38-impl-T-P2-109
claimed_at: "2026-12-03T04:56:20Z"
size: M
priority: normal
depends_on: [T-P2-94]
human_gate: null
touches:
  - ".plan/mutation-equivalents.json"
  - "scripts/mutation-equivalents.mjs"
  - "scripts/mutation-ledger.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "stryker.config.gate.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-equivalents.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-109 — Committed equivalence register

> **Status:** `review` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 10. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

`.plan/mutation-equivalents.json` holds the only equivalent mutants any score may honour: entries keyed by mutant key, pinned commit and source hash of the enclosing function, each with its reason, added only through §9 review; the verifier and step 65 apply it; a stale entry is void; > 2 % per package stops per §10.

## Why

Before D-15, up to 2 % equivalents could be recorded only in a handoff and still raise a score (T-P2-64 step 3). The adversarial review flagged that as unauditable. D-15: equivalents count as undetected unless they are in this committed, reviewed, source-pinned register.

## Read first

- D-15 Decision 10; `scripts/mutation-enumerate.mjs` (`mutantKey`, T-P2-94); `fullDenominatorScore` (T-P2-95) if landed; `scripts/mutation-ledger.mjs` (T-P2-96) if landed.

## Deliverables

- `.plan/mutation-equivalents.json`: `{ "entries": [ { "key": {file, mutator, location, replacement}, "commit", "enclosingSourceSha256", "reason", "reviewedBy" } ] }`, canonical order, empty at landing.
- `scripts/mutation-equivalents.mjs`: load, validate (schema, duplicate keys), `applicable(entry, C)` (the enclosing function's source at C hashes to the pinned value; otherwise void), and the per-package 2 % check (exceeding it is an error that tells the agent to stop per §10).
- Wiring: step 65 and `fullDenominatorScore` apply only applicable entries. If T-P2-96 has landed, wire the register into its verifier in `scripts/mutation-ledger.mjs`; if not, T-P2-96 wires it (its verifier accepts no equivalent until a register exists).

## Instructions

1. Locate the enclosing function of a mutant by a TypeScript-AST parse at C; hash its exact source text.
2. The register is reviewed like code: §9 reviewers check each new entry's reason against the source; a handoff-only equivalent never adjusts a score.
3. `// Stryker disable` comments stay forbidden without an owner decision.

## Acceptance criteria

- [x] tests show a register entry is honoured (the mutant leaves the undetected count) — `npx vitest run tests/mutation-equivalents.test.ts`
- [x] tests show a stale entry (enclosing source changed) is ignored
- [x] tests show a handoff-only equivalent does not change the score
- [x] tests show more than 2 % registered equivalents in a package fails with the §10 stop message
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Adding real entries (each area task proposes its own, reviewed under §9).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-109"; record D-15.

### 2026-12-03T05:30Z · wf38-impl-T-P2-109 · in-progress → review
- Did: `.plan/mutation-equivalents.json` committed empty and canonical (`{ "entries": [] }`, canonicalJson). `scripts/mutation-equivalents.mjs`: `readRegister`/`validateRegister` (exact field sets for entry and key; `key.file` a `packages/<pkg>/src/*.ts` source; 1-based location, start before end; 40-hex commit; 64-hex sha256; non-empty reason and reviewedBy; duplicate mutant keys; canonical order = sorted by mutant key; canonical file text), `entryKey` (= mutantKey of T-P2-94), `enclosingSource` (TypeScript-AST parse with the TS 7 API over a virtual file system, `typescript/unstable/sync` + `unstable/fs`: innermost function-like node strictly containing the mutant's range, exact text from its first token to its end; a mutant with no enclosing function, or that is a whole top-level function, takes the whole file, so any edit voids it), `pin`, `applicable(entry, C, readSource)`, `applicableEntries`, `registerFailures` (adds: each entry must hash to its pinned value at its own commit), `shareFailure` (> 2 % per package → "STOP and escalate for an owner decision (PROTOCOL §10)"), and a CLI (`--check`, `--pin '<key json>' [--commit]`) for area tasks proposing entries. Wiring: step 65 validates the register in every mode (unset included, so `pnpm check` gates it), passes `fullDenominatorScore` only the entries applicable at HEAD, prints each void entry under its package ("counted undetected"), and fails a whole-package run whose honoured equivalents exceed 2 % of its mutants; a PR run (a part of a package) does not apply the per-package limit. `fullDenominatorScore` accepts register entries with object keys (and the earlier `{ key: string }`/string forms); its doc names applicableEntries as the only source.
- Deviations / notes for the reviewer:
  - `scripts/mutation-ledger.mjs` is untouched: T-P2-96 has not landed (status todo), so per the Deliverables T-P2-96 wires the register into its verifier (use `readRegister` + `applicableEntries(register, C, gitSource(root))` + `shareFailure`).
  - The 2 % share counts honoured equivalents (applicable, undetected, in the scored population) over the package's scored mutants (equivalents included); it is checked only on whole-package runs (nightly), since a PR run's denominator is a slice of the package. `stryker.config.gate.mjs` does not import the new module (keeps the TypeScript API out of Stryker's config process); it maps an object key with mutantKey itself.
  - Step 65 judges applicability at `git rev-parse HEAD`; a dirty worktree is scored against HEAD's source.
  - Instruction 3 (`// Stryker disable` forbidden): no new gate added; `packages/*/src` holds no such comment today (`grep -rln "Stryker disable" packages/*/src` → none), and the strict score already counts every Ignored mutant undetected (T-P2-95), so a disable comment cannot raise a score.
  - `vitest.config.ts`: one SPAWNING_TESTS entry added (`tests/mutation-equivalents.test.ts` runs git), membership-only per §8 (not a touch).
- Acceptance:
  - [x] register entry honoured: `npx vitest run tests/mutation-equivalents.test.ts` → exit 0, 14 passed ("a register entry is honoured…", "step 65 honours an applicable committed entry…")
  - [x] stale entry ignored: same run ("an entry applies at C only while…", "…and ignores a stale one")
  - [x] handoff-only equivalent does not change the score: same run ("a handoff-only equivalent does not change the score: only the committed register is read")
  - [x] > 2 % fails with the §10 stop message: same run ("more than 2 % registered equivalents…", "step 65 stops a whole-package run…")
  - [ ] `pnpm check` exits 0: §7 exception (a) implementer run (detached, worktree, 2026-12-03T05:24Z) → exit 0, "run-check: all steps passed"; vitest 3 failed | 14636 passed, the 3 failures being the known `evaluate-decision.differential` baseline; baseline-only: yes. Left for the reviewer's solo §9 step 5 tick.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (642 tasks valid, 1 warning: stale tracker on the branch, by design); `node scripts/mutation-equivalents.mjs --check` → 0 ("0 entries, valid"); no generator output changes (no regenerated artifact touched).
- Pre-review gate: no `packages/*` touched; `npx vitest run tests/mutation-equivalents.test.ts tests/mutation-gate.test.ts tests/mutation-enumerate.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → 5 files, 289 passed; check-step modules run alone: `65-mutation` → 0, `10-plan-lint` → 0.
- Implementer mutations (each run against tests/mutation-equivalents.test.ts + tests/mutation-gate.test.ts; all killed):
  - hash compare inverted / removed → "an entry applies at C only while…", "registerFailures reads the committed file…"
  - missing file not void → "an entry applies at C only while…"
  - strict-containment exclusion dropped; no-function fallback → null; offset line-range guard removed; node containment end check removed → "finds the enclosing function…"
  - function kinds ignored → "an entry applies at C…", CLI test
  - duplicate check, canonical order, every schema field guard (entry fields, key fields, file, mutator, replacement, location order, positions ≥ 1, commit regex, sha regex, reason, reviewedBy, top-level shape) removed → "validates the schema, refuses duplicate keys…"
  - canonical text check removed; pin-at-own-commit check removed; missing register accepted → "registerFailures reads the committed file…"
  - share `<=` → `<`; share guard removed → "more than 2 %…", "step 65 stops…"
  - gate: object key not mapped → "a register entry is honoured…", PR-run test
  - step 65: register failures ignored → "consistency mode fails on an invalid register"; all entries instead of applicable → "…ignores a stale one"; share check skipped → "step 65 stops…"; share applied in PR mode → "a PR run scores part of a package…"; void line not printed / printed for every package → "…ignores a stale one" (the second survived first; an assertion that the void line appears once was added, then killed).
- `git diff --stat main...HEAD`: 8 files, all in touches (plus the task file and the SPAWNING_TESTS line); no tracker edits.
- Open: none. Next: T-P2-96 consumes `readRegister`/`applicableEntries`/`shareFailure` in its verifier; area tasks propose entries with `node scripts/mutation-equivalents.mjs --pin '<key>' --commit <C>`.
