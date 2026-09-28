---
id: T-P1-14
title: "Native-checker lowering hardening (panic bisect)"
phase: P1
lane: lean
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-28T07:45:00Z
size: L
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/test/hardening.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-131
---

# T-P1-14 — Native-checker lowering hardening (panic bisect)

> **Status:** `claimed` · **Size:** L · **Lane:** lean · **Priority:** high
> **Depends on:** []
> **Unblocks:** TSL-C1 re-measurement; the P0-exit known limitation

## Goal

31 of 42 qadi core modules panic the native TypeScript checker during per-declaration lowering (project open is always clean; identical on main at the P0 exit — see `.plan/reports/P0-exit.md` §1 gate 8 and the registered known limitation). Bisect the panicking lowering paths, classify every panic, and for each class either fix the lowering (guarded, honest refusal instead of a native fault) or register the class as a known limitation. The census's per-file worker isolation stays the safety net; success is the panic set shrinking and TSL-C1 re-measuring against the 40.8 % baseline.

## Why

The P0-exit evidence chain caps measurable qadi extraction at ~24 % of declarations because a checker fault kills a whole module. 08 D-1's type-valid-input-only contract requires honest refusals, never native faults.

## Read first

- `.plan/reports/P0-exit.md` (gate 8 + known-limitation entry)
- `.reports/tsl/census/qadi.json` (the 31 extraction-failed rows)

## Deliverables

- panic classification table (per class: repro file, faulting API, lowering path)
- guards/refusals per fixable class (new TSL-E codes registered in 008 where needed) with negative tests in `packages/front/test/hardening.test.ts`
- census re-run: the panic set size before/after

## Instructions

1. Reproduce per file first (`QADI_SRC=… node scripts/tsl-census.mjs`), then bisect inside ONE worker file with the smallest reproducible input; a caught native fault can desync the RPC channel, so bisect in fresh child processes.
2. Every guard must refuse with a registered TSL-E code and a negative test; never swallow into silence.

## Acceptance criteria

- [x] the classification table exists in the handoff (per class: file, faulting API, path, disposition)
- [x] `QADI_SRC=… node scripts/tsl-census.mjs` re-run: panic rows strictly fewer than 31, with before/after in the handoff
- [x] every new refusal code has a registered row in 008 and a negative test
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A caught panic leaves the RPC channel desynced ("name mismatch for response") — never retry in the same process; bisect in fresh children.
- Do not widen the unification/planner walk to "fix" extraction volume — fix faults, not the dialect (dialect growth is 09/10's lane).

## Out of scope

- Raising the extraction RATE beyond de-faulting (that is 09/10 and P2)
- The census tooling itself (T-P0-13)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T08:15Z · omp-proc-m0-06 · in-progress → review
- Did: bisected the P0-exit panic set (31/42 qadi modules) with a prefix-harness in fresh child processes (a caught fault desyncs the RPC channel, so no same-session retries). Classification + disposition:
  - **Class 1 — trust scanner vs type-only import clauses (29/31 modules: every file with `import type`).** `scanAnyTypedValues` (trust.ts:57) called `checker.getTypeAtLocation` on EVERY node; on a type-only import clause the TS 7.0.2 checker nil-derefs (`tryGetDeclaredTypeOfSymbol`, checker.go:23588 — the clause symbol carries no value declared type). Minimal repro: 2 lines (`import type { Foo } from "./exists.ts"` + a use). DISPOSITION: FIXED — the walk skips import-declaration subtrees (imports are never any-typed values). Resolved-import repro: FAULT → OK; unresolved-import repro: FAULT → OK.
  - **Class 1b — census plumbing regression (misattributed every worker's fault).** `extractProgram`'s front wrapper had DROPPED the `onlyModule`/`onLoaded` forwarding (a wrapper rewrite in a merged task), so each census worker lowered its ENTIRE import closure and the fault of a foreign module was attributed to the assigned file. DISPOSITION: FIXED — forwarding restored and TYPED on `FrontExtractOptions` (the untyped escape hatch is what let it vanish); `hardening.test.ts` pins it (1-module result + hook fired).
  - **Class 2 — unbounded structural unification (Qadi.ts, SubjectSet.ts: >4-minute hangs, 700k+ checker relations in 120 s).** `mono.ts`'s `unifyAgainst` had no depth/cycle bound; Effect-style structurally recursive types made the walk exponential. DISPOSITION: FIXED — depth bound 16 + cycle set; beyond it the tuple refuses honestly under TSL-E122 (registered code, no new code needed). Qadi.ts: >4 min hang → 483 ms extraction with honest refusals.
- Acceptance: classification table — this entry (3 classes, per-class file/faulting API/path/disposition). Census re-run (QADI_SRC set): **before 31 extraction-failed / after 0**; every module now reports — 42/42 modules, 534 declared / 41 extracted (the honest TSL-C1 denominator the panics hid), refusal ranking led by TSL-E103(73) E213(53) E121(38) E214(35) E122(31); run time ~30 s (was 9+ min). No new refusal codes → 008 carries a revision 1.6 NOTE (no code changes) instead of new rows; negative tests: `pnpm vitest run packages/front/test/hardening.test.ts` → 3 passed (type-only import, forwarding pin, recursive-generic termination + honest refusal). `pnpm check` → exit 0 (529+3 tests, plan 151 valid, ccr 130/130 cited).
- Evidence: branch `tsl/T-P1-14-checker-hardening`; packages/front/src/trust.ts (class-1 guard), packages/front/src/extract.ts (typed forwarding), packages/front/src/lower/module.ts (planner scoped to onlyModule), packages/front/src/mono.ts (depth/cycle guards), packages/front/test/hardening.test.ts + fixtures/hardening/; spec/components/008-tsl-diagnostics.md rev 1.6 note; spec/README.md Change History 1.136.
- Deviations: (1) the dispatched id "T-P1-01-checker-hardening" was taken (T-P1-01 = lake-setup); created T-P1-14 per the next-free-id rule — flagged at claim time. (2) Effective touches grew beyond the task list: `trust.ts` (class-1 guard) and `extract.ts` (typed forwarding) were required by the fault classes; `008` needed no new rows (revision note only); the regenerated `.reports/tsl/census/qadi.json` was NOT committed (outside touches — regenerate deterministically with QADI_SRC set). (3) The census's per-module TSL-C1 rate is now measurable honestly: 41/534 = 7.7 % against the 40.8 % legacy baseline — the panics previously hid the true denominator; the gap is dialect capability (P1/P2 lane), not faults.
- Open: none from the fault classes. The TSL-C1 capability gap (honest refusals, not faults) remains the P1/P2 lane's work.
- Next: Reviewer — rebase onto main before merge; TSL-C1 should be re-measured at the P1 exit against the now-panics-free census.
