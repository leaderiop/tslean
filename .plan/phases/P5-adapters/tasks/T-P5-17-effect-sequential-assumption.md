---
id: T-P5-17
title: "Record the Effect adapter's sequential-only assumption (EL-COMP-011 §7) on every extracted Effect computation"
phase: P5
lane: adapters
status: in-progress
owner: wf112-impl-T-P5-17
claimed_at: 2026-12-18T10:45:13Z
size: S
priority: normal
depends_on: [T-P5-08, T-P6-72]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/t-p5-17-effect-sequential-assumption.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "spec/components/011-effect-adapter.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/README.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "tests/t-p5-08-adapter-boundary.test.ts"
kpis: []
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-341
---

# T-P5-17 — Record the Effect adapter's sequential-only assumption (EL-COMP-011 §7) on every extracted Effect computation

> **Status:** `todo` · **Size:** S · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-08](T-P5-08-p508-normative.md), [T-P6-72](../../P6-generality/tasks/T-P6-72-port-operation-contract.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

Every extracted declaration that builds or returns an Effect computation carries one located assumption whose note is the sequential-only statement of EL-COMP-011 §7, verbatim, so every report of a module using the Effect adapter states it, through the same assumption register the Promise/async adapter uses for `a:realm.4.<name>` (EL-COMP-011 §11).

## Why

EL-COMP-011 §7: "Every report of a module using this adapter states, verbatim: sequential semantics only: no fibers, no concurrency, no `Scope`/resource lifetimes, no `Stream`s — a verified function runs its `EffM` to completion on one logical thread." ADR-EL-016: the adapter reports through "the same … reporting mechanisms used by other libraries". In the new pipeline no source emits the statement (found by T-P5-08, 2026-12-17: `grep -rn 'sequential semantics only' packages/*/src` → nothing); the async adapter's equivalent is `asyncAssumptions` (`packages/front/src/adapters/async.ts`, called from `packages/front/src/extract.ts`). BEH-EL-027 (EL-BEH-007) states the gap and names this task.

## Read first

- `spec/components/011-effect-adapter.md` §7, §11 (*Assumption*)
- `spec/behaviors/007-p5-library-adapters.md` BEH-EL-027
- `packages/front/src/adapters/async.ts` (`asyncAssumptions`, `ASYNC_ASSUMPTION_PREFIX`), `packages/front/src/extract.ts`

## Deliverables

- the assumption (id prefix and kind chosen to fit EL-COMP-005's assumption kinds; one per extracted Effect declaration, located at it), emitted by the Effect adapter and collected in `extract.ts` beside `asyncAssumptions`;
- tests in `packages/front/test/t-p5-16*.test.ts`: a gen block, a row constant and a function returning an Effect each carry it verbatim; a module without Effect carries none;
- the regenerated TSIR goldens, Lean corpus and report digest (the assumption register changes: every new register entry listed in the handoff, R3);
- EL-COMP-011 §7 names the assumption; BEH-EL-027's gap sentence becomes the enforced statement; a CCR row.

## Instructions

1. Reuse the async adapter's shape; do not add a TSIR kind unless EL-COMP-005's assumption kinds cannot carry it (then it is a schema change, PROTOCOL §7 exception (a)).

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/t-p5-16*.test.ts` → exit 0
- [ ] regenerated artifacts: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (step 72), `node --experimental-strip-types scripts/gen-corpus-lean.mjs` (steps 74, 77), the digest (`packages/cli/test/verify.test.ts`); claims-part changes listed in the handoff (R3)
- [ ] spec gates exit 0 (`node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- T-P6-72 records the Layer binding's ASSUMED port contract at the port operation call site in the same adapter file; rebase onto it, do not duplicate its assumption.

## Out of scope

- Modelling fibers, concurrency, `Scope` or `Stream` (P8+).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
