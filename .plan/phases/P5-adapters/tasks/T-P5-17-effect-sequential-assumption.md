---
id: T-P5-17
title: "Record the Effect adapter's sequential-only assumption (EL-COMP-011 §7) on every extracted Effect computation"
phase: P5
lane: adapters
status: review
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

- [x] `npx vitest run packages/front/test/t-p5-17-effect-sequential-assumption.test.ts` → exit 0 (the test glob was narrowed at claim, cf9043401)
- [x] regenerated artifacts: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (step 72), `node --experimental-strip-types scripts/gen-corpus-lean.mjs` (steps 74, 77), the digest (`packages/cli/test/verify.test.ts`); claims-part changes listed in the handoff (R3)
- [x] spec gates exit 0 (`node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- T-P6-72 records the Layer binding's ASSUMED port contract at the port operation call site in the same adapter file; rebase onto it, do not duplicate its assumption.

## Out of scope

- Modelling fibers, concurrency, `Scope` or `Stream` (P8+).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-18T12:20Z · wf112-impl-T-P5-17 · in-progress → review
- Did: claimed fresh (cf9043401; the orchestrator called it a change request, but the task was `todo` with no branch and no handoff, so there were no reviewer findings to fix; CCR-EL-341 reserved; the test glob `t-p5-16*` (a filing-number slip) narrowed to `packages/front/test/t-p5-17-effect-sequential-assumption.test.ts`). `packages/front/src/adapters/effect.ts`: `EFFECT_SEQUENTIAL_PREFIX` (`a:effect.sequential.`), `EFFECT_SEQUENTIAL_NOTE` (EL-COMP-011 §7 verbatim) and `effectAssumptions(module)`: one located assumption, kind `realm` (an existing EL-COMP-005 §7 kind, no schema change, as the async adapter's `a:realm.4.<name>`), at the span of every surviving function or constant whose type, a parameter or a body node holds the carrier `lib pkg:effect/Effect#Effect`. `packages/front/src/extract.ts` collects it beside `asyncAssumptions`. That import makes extract.ts a core seam (INV-EL-021): `tests/t-p5-08-adapter-boundary.test.ts` `EFFECT_SEAMS`, BEH-EL-025, INV-EL-021 and the traceability row gain it (plan commit c947260ab). Spec: EL-COMP-011 1.13 §7 *Assumption*; EL-BEH-007 1.4 (BEH-EL-027's gap paragraph becomes the enforced statement; the BEH-EL-025 seam list); invariants 1.20; traceability 1.13; README 1.345 (CCR-EL-341).
- Acceptance:
  - `npx vitest run packages/front/test/t-p5-17-effect-sequential-assumption.test.ts` → exit 0, 8 passed (gen block constant `block`, row constant `one`, function `twice` each carry `a:effect.sequential.<name>`, kind realm, at the declaration span, note verbatim; `bump` in the same module and the Effect-free module carry none; the note equals §7's quote in the spec file; unit cases of `effectAssumptions`)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 53 written, 9 changed (the Effect corpus modules: authorization-service, class-service-port, decisions-fail-closed, ledger-service, payment-port, payment-service, service-port, signature-history, workflow-effect-rows; assumptions only); `--check` → 53 byte-identical (twice: generator and step 72)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → 158 files, no diff (steps 74, 77 exit 0)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, TSL-C3 271/335 (80.90 %), unchanged
  - R3 claims part (`jq '{verdict, steps, summary, register, theorems}'`, main vs branch): only `register` changes: 22 entries added, kind `realm`, level ASSUMED, scope declaration, each on its declaration: `a:effect.sequential.{Directory.findUser, SignatureHistory.signaturesFor, activate, allRow, authorize, catchRow, catchTagRow, checkout, failRow, flatMapRow, genRow, lookup, lookupName, mapRow, optionRow, processPayment, resolveAttribute, resultRow, signatureCount, succeedRow, syncRow, transfer}`. No removal; verdict, steps, summary and theorems unchanged. Reason: the deliverable itself (every report of a module using the adapter states §7).
  - `.reports/tsl/drt/pr.json` re-pinned (`pnpm ts-lean drt --profile pr` → PASS, 27604 cases, 0 divergences, seed 1592606800): only `modules[].tsirHash` of the 9 Effect modules changed (touches amended on main, 99fd4c4ad; no active task held it, D-14); the run also rewrote `.reports/tsl/drt/divergences.json` (`profile` nightly → pr), restored, not committed. `.reports/tsl/verify/report.json` committed with the digest (its sha256/bytes are in the digest; touches e0d4e8984, as T-P6-52 did).
  - spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries; 288 links; 335 registered, 335 cited)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config change)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (ok); `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P5-17` exit 0 (all inside touches on main).
- Pre-review gate: `npx vitest run packages/front` exit 0 (178 files, 8946 tests); `npx vitest run packages/cli` exit 0 (41 files, 927 tests); `npx vitest run tests/t-p5-08-adapter-boundary.test.ts` exit 0 (5/5); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time, each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 77-regeneration, 80-drt-pr, 88-census-generality-fresh.
- Tree: branch tree 2b2b5e6c2 (before this entry); base main e0d4e8984 (merged in).
- Baseline-only: n/a (no full run by the implementer, §7)
- Probes (implementer mutations, each → killing test in `t-p5-17-effect-sequential-assumption.test.ts`): M1 any `lib` type counts (`model === EFFECT_TYPE` dropped) → unit case (`option`); M2 every function → `bump carries none` + unit; M3 every constant → `a module without Effect carries none` + unit; M4 extract.ts no longer collects → 4 integration tests; M5 note changed → 3 tests; M6 span changed → 3 tests; M8 parameters not scanned → unit (`param`); M9 body not scanned → unit (`body`); M10 constant value not scanned → unit (`valued`); M11 constant type not scanned → unit (`typed`); M12 no recursion → unit; M13 null guard dropped → unit (`plain`'s null field, added after it first survived); M14 kind `external` → 3 tests; M15 prefix changed → 5 tests. M7 (the `Array.isArray` branch dropped) survived as equivalent (an array's `Object.values` are its elements); the branch was removed instead. Also `tests/t-p5-08-adapter-boundary.test.ts` failed before extract.ts joined `EFFECT_SEAMS` (seam gate live).
- Regenerated artifacts: changed: 9 TSIR goldens, the digest (register +22) and the verify report, the DRT pr pin (tsirHash of 9 modules); Lean corpus unchanged.
- Flakes: none.
- Evidence: commits d86221554, the code/tests commits on `tsl/T-P5-17-effect-sequential-assumption`.
- Deviations: (1) touches amended on main three times (all free; §6.3): `+.reports/tsl/drt/pr.json` (99fd4c4ad), `+spec/invariants.md +spec/traceability.md +tests/t-p5-08-adapter-boundary.test.ts` (c947260ab: the seam gate), `+.reports/tsl/verify/report.json` (e0d4e8984). (2) Kind `realm` with the id prefix `a:effect.sequential.` (not a numbered `a:realm.N`): §7 is no EL-COMP-007 §10 realm assumption, so no module-wide entry is added; verify's register treats it like `a:realm.4.<name>` (kind realm, scope declaration). (3) Ids are `<prefix><name>` like the async adapter's, so two corpus modules with a same-named Effect declaration would share one register id (it lists both modules); none does today.
- Open: none.
- Next: the reviewer runs the pre-merge gate (front, cli suites; tests/t-p5-08; steps 71-74, 77, 80, 88) and R4 (goldens → Lean corpus → digest; and re-pin `pr.json` if the rebase moves any corpus TSIR).

