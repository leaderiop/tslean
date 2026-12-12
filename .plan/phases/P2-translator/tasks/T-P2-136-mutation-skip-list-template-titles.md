---
id: T-P2-136
title: "Step 65's skip-list consistency check accepts the exact names of tests whose title is a template literal with substitutions"
phase: P2
lane: process
status: in-progress
owner: wf51-impl-T-P2-136
claimed_at: "2026-12-12T11:19:39Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "stryker.config.gate.mjs"
  - "tests/mutation-gate.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-136 — The skip-list consistency check accepts template-titled tests

> **Status:** `in-progress` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2 and 5 (the dry run must be green), Decision 13 (never drop a test that can tell mutants apart). Filed by wf50-impl-T-P2-120 (PROTOCOL §6 step 5 and §10) from T-P2-120's dry run (2026-12-12).

## Goal

`consistencyFailures` in `stryker.config.gate.mjs` (check-step 65, `tests/mutation-gate.test.ts`) accepts a skipped name whose segment is produced by a test title written as a template literal **with** substitutions (for example `` it(`${kill.site}: read ${kill.read}${kill.sticky ? " recurring" : ""} in ${kill.target}`, …) `` in `packages/front/test/lower-panic.test.ts`), and still rejects a renamed, truncated or deleted test or describe block as today.

## Why

T-P2-120 must list 27 per-entry tests of `named kills: the wraps the sampled sweep does not pick (T-CHK-13)` (lower-panic.test.ts) in `stryker.config.skip.json`: each looks its wrap up in front's own source text (`sites()`, "the line moved or changed: update the entry"), so it fails in the instrumented sandbox for every mutant. Their titles come from `NAMED_KILLS` through a template literal, so no test file contains the segment as a whole string literal (`titleLiterals`), and step 65 reports all 27 as "which no test of packages/front/test defines". Evidence: with T-P2-120's skip list, `consistencyFailures` returns exactly those 27 failures (branch `tsl/T-P2-120-front-dry-run-skip-list`, 2026-12-12). T-P2-120 is blocked on this task.

## Instructions

1. Test first in `tests/mutation-gate.test.ts`: a fixture test file whose `it` title is a template literal with substitutions, a skip entry naming one of its expanded titles (accepted), and the rejections that must keep holding: a name whose static parts differ (a renamed title), a truncated name, a describe renamed around it.
2. Extend the matcher (keep `titleLiterals` for literals): a template literal with substitutions matches a segment when the segment is its static parts in order, anchored at both ends, each substitution matching at least one character. Parse the template's `${…}` with brace depth and nested strings; do not use a regex over the whole file text.
3. State in the doc comment what the template form does not check (the substituted values; that a data-driven entry still exists), and why that is acceptable: the entry still names a test whose static title exists, and a renamed static part is caught.
4. If you find a stronger check of the same cost (for example: every substituted value of the matched name appears as a string literal of the same file), prefer it and say why in the handoff.

## Acceptance criteria

- [ ] the new tests fail on `main` and pass on the branch
- [ ] with T-P2-120's skip list (`git show tsl/T-P2-120-front-dry-run-skip-list:stryker.config.skip.json`), `consistencyFailures` returns `[]` (show it with a throwaway root)
- [ ] `npx vitest run tests/mutation-gate.test.ts` green
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` exits 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Never loosen the literal path: `rejects a truncated title` and `rejects a renamed describe block` stay green unchanged.
- Do not change the skip mechanism (exact full names in `stryker.setup.vitest.mjs`); a describe-level or prefix entry would skip tests added later without review (D-15 Decision 13).

## Out of scope

- The skip list itself (T-P2-120); the front time-bound failure (T-P2-137).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf50-impl-T-P2-120 · created
- Filed from T-P2-120's dry run: 27 of the 44 source-text names T-P2-120 must skip are template-titled and fail step 65's consistency check. T-P2-120 depends on this task.
