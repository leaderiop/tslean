---
id: T-P2-141
title: "Front's mutation dry run hands its per-test coverage to Stryker within V8's JSON limit (T-P2-121 blocker)"
phase: P2
lane: front
status: in-progress
owner: wf58-impl-T-P2-141
claimed_at: 2026-12-12T19:40:07Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "patches/**"
  - "package.json"
  - "pnpm-lock.yaml"
  - "tests/stryker-coverage-copy.test.ts"
  - ".reports/tsl/mutation-cost/README.md"
kpis: []
adrs: []
evidence: []
---

# T-P2-141 — Front's mutation dry run hands its per-test coverage to Stryker within V8's JSON limit

> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decision 13 (cost at the root, each change gated on identical mutant statuses at the same commit). Filed by wf57-impl-T-P2-121 (PROTOCOL §6 step 5) from T-P2-121's head enumeration (2026-12-12). T-P2-121 depends on it.

## Goal

Stryker's front dry run completes and returns its coverage when front's mutants stop being static (T-P2-121's branch), and every mutant's plan (kind, static flag, test filter) at `main` is unchanged by the fix.

## Why (measured)

T-P2-121 moves front's collection-time extractions into the tests through `memoInTests` (`packages/front/test/support/extract-cache.ts`), which records the mutants a shared extraction reached against **every** test that reads it, so a mutant run still runs every test that could kill it. On its branch (fd1b432e) `node scripts/mutation-enumerate.mjs --package front --json --timing` ran the whole dry run (7,632 passed, 46 skipped, 1,303 s and 1,379 s in two attempts) and then the test-runner child aborted twice with `FATAL ERROR: Zone Allocation failed - process out of memory`, native stack `Builtin_JsonStringify → FastJsonStringifier → OutBuffer<unsigned short>::Extend → Zone::Expand`: the JSON of the dry-run result (`child-process-proxy-worker.js` `serialize`, `JSON.stringify`) outgrew V8's buffer. Its two-byte form (some test names are not Latin-1) doubles the bytes.

A counting probe of the memo (one dry run) measured what the change adds: about **5.0 million** per-test coverage entries (test, mutant) per pass, 3.0 million of them `lower-panic.test.ts` (22,572 mutants reached by its traced runs × 131 tests that read them) and 1.06 million `extractCached`'s shared projects. The rest of the coverage (the tests that extract inside `it` on `main`) is unmeasured; since `main`'s dry run completes (T-P2-120) and the branch's does not, `main`'s own coverage JSON is close to the same limit, so front's dry run can break on any test addition that reaches many mutants.

## Read first

- T-P2-121's handoff (the probe, the crash log lines) and its `packages/front/test/support/extract-cache.ts`.
- `node_modules/@stryker-mutator/core/dist/src/child-proxy/child-process-proxy-worker.js` (`serialize`), `.../utils/string-utils.js`; the vitest runner's `readMutantCoverage` and `stryker-setup.js` (`takeMutantCoverage`); `patches/README.md` (the coverage-copy patch, T-P2-103).

## Instructions

1. Measure `main`'s front dry-run coverage: per-test entries, static entries, and the length of the dry-run result's JSON (a temporary hook in a scratch copy, never in `node_modules` shared through the pnpm store). Record it against V8's limits.
2. Pick the smallest change that keeps the result within the limit with a stated margin and cannot change any plan: for example a runner patch that moves the coverage out of the IPC message (a file the parent reads), or one that sends it in pieces. State why each option rejected was rejected.
3. Gate (Decision 13): front's whole-package mutant plan at `main` is identical before and after (plan kind, static flag, test filter), compared as T-P2-103 did; and T-P2-121's branch enumerates.

## Acceptance criteria

- [ ] `main`'s dry-run coverage size and the limit, with the margin, in the handoff
- [ ] the whole-package front plan at `main` identical before and after the fix (cite both enumerations and the comparison)
- [ ] `node scripts/mutation-enumerate.mjs --package front --json --timing` exits 0 on T-P2-121's branch rebased on this fix
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Editing a file under `node_modules/.pnpm` edits the shared pnpm store (hard links): every worktree sees it. Patch through `pnpm.patchedDependencies` only.
- A patch on the runner is re-checked on every Stryker bump (`tests/stryker-coverage-copy.test.ts`, `patches/README.md` re-run rule).

## Out of scope

- T-P2-121's test changes; the score itself (T-P2-64 and its areas).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf57-impl-T-P2-121 · created
- Filed from T-P2-121's head enumeration: the dry run completes, then its coverage JSON aborts the runner. T-P2-121 is blocked on this task.
