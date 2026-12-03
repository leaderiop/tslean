---
id: T-P2-109
title: "Committed equivalence register .plan/mutation-equivalents.json, keyed by mutant key, commit and enclosing-function source hash"
phase: P2
lane: process
status: in-progress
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

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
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

- [ ] tests show a register entry is honoured (the mutant leaves the undetected count) — `npx vitest run tests/mutation-equivalents.test.ts`
- [ ] tests show a stale entry (enclosing source changed) is ignored
- [ ] tests show a handoff-only equivalent does not change the score
- [ ] tests show more than 2 % registered equivalents in a package fails with the §10 stop message
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Adding real entries (each area task proposes its own, reviewed under §9).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-109"; record D-15.
