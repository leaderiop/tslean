---
id: T-P5-05
title: "Promise/async adapter (sequential semantics)"
phase: P5
lane: adapters
status: in-progress
owner: wf7-impl-T-P5-05
claimed_at: "2026-11-30T00:10:18Z"
size: M
priority: normal
depends_on: [T-P3-06, T-P2-06, T-P4-05, T-P2-10, T-P5-01]
human_gate: null
touches:
  - "packages/front/src/adapters/async.ts"
  - "lean/TsLean/Lib/Async.lean"
  - "packages/translate/src/adapters/async.ts"
  - "packages/front/test/adapter-async.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "packages/front/src/registry/async.ts"
  - "spec/components/008-tsl-diagnostics.md"
  # §6.3 scope amendments (T-P5-05; no in-flight task touches them): the adapter's hooks in the lowering it extends
  - "packages/front/src/lower/expr.ts"          # `await`, async lambdas, the awaited/unawaited call type, the scheduling refusals, E308 at a module reference, the async contextual type
  - "packages/front/src/lower/module.ts"        # the async frame, the awaited result type, `effects.async`
  - "packages/front/src/lower/stmt.ts"          # `for await`
  - "packages/front/src/extract.ts"             # the located `a:realm.4.<name>` assumption of every surviving async function
  - "packages/front/src/diagnostics.ts"         # TSL-E308 (registered in spec 008 since CCR-EL-132), TSL-E406, TSL-E407
  - "packages/front/test/fixtures/adapter-async/**"
  - "packages/front/test/lower-panic.test.ts"   # the panic sweep reaches the adapter's contained reads through the adapter-async fixture
  - "packages/front/test/ownership-exact.test.ts" # `Promise.resolve<Len>(xs)` (nrExtPromise) is now TSL-E407, refused before its argument is related
  # the DRT acceptance ("a translated async example builds and passes DRT"): a corpus module and its regenerated artifacts (D-11, R1/R3)
  - "fixtures/apps/volume-quote.ts"
  - "fixtures/README.md"
  - "scripts/run-check.mjs"                     # a SKIP entry for fixtures/apps/volume-quote.ts: the legacy pipeline refuses async (no proof/Proof pairing can exist)
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  # the corpus gains a module: the tests that pin the corpus's composition, and the in-process Node side of the oracle test, which awaits an async function (the task's Pitfall)
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/module-statements.test.ts" # `const mod = await import(…)` at module level is now TSL-E406 (a top-level await), was TSL-E214
kpis: [TSL-C3]
adrs: [ADR-EL-016, ADR-EL-012]
evidence: []
ccr: CCR-EL-246
---

# T-P5-05 — Promise/async adapter (sequential semantics)

> **Status:** `in-progress` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P3-06](../../P3-ownership/tasks/T-P3-06-callbacks-realm.md), [T-P2-06](../../P2-translator/tasks/T-P2-06-emit-functions.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-P2-10](../../P2-translator/tasks/T-P2-10-cli-verify-report.md), [T-P5-01](T-P5-01-effect-adapter-spec.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md), [T-P6-03a](../../P6-generality/tasks/T-P6-03a-generality-proofs-a.md), [T-P6-03b](../../P6-generality/tasks/T-P6-03b-generality-proofs-b.md), [T-P6-03c](../../P6-generality/tasks/T-P6-03c-generality-proofs-c.md)

## Goal

`async` functions and `await` are translated with sequential semantics (`await` = bind), under the refusal rule 'no shared mutable state is read or written across an `await`' and a declared assumption 'no concurrent interleaving is modelled'. `Promise.all` over independent pure computations is allowed; `Promise.race`, timers and events are refused.

## Why

Most non-Effect TS business code is `async`. Sequential semantics are sound exactly when nothing shared can change across an await (review T5d).

## Read first

- `spec/components/007-ownership-tier1.md`
- the ECMAScript job-queue semantics (for the assumption text)

## Deliverables

- front/translate/Lean pieces + tests + a spec section + a CCR row

## Instructions

1. Detection: an `await` inside a function that reads or writes a captured or module-level mutable binding → refuse (`TSL-E4xx`).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/adapter-async.test.ts` passes
- [ ] a translated async example builds and passes DRT
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- An `async` function that throws produces a rejected promise, not a synchronous throw. The DRT TS runner must `await` and capture the rejection.

## Out of scope

- Concurrency (P8+)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
