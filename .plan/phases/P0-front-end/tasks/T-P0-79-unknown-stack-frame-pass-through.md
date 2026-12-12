---
id: T-P0-79
title: "Decide and implement the `unknown` pass-through in a stack frame: `iterative-json-depth-guard#exceedsJsonDepth` is extracted (or its refusal is recorded as final)"
phase: P0
lane: front
status: in-progress
owner: wf52-impl-T-P0-79
claimed_at: 2026-12-12T11:45:34Z
size: M
priority: normal
depends_on: [T-P0-45]
human_gate: null
touches:
  - "packages/front/src/**"
  - "packages/front/test/**"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-E3, TSL-C3]
adrs: [ADR-EL-001, ADR-EL-005]
evidence: []
ccr: CCR-EL-301
---

# T-P0-79 — `unknown` stored in a stack frame (iterative depth guard)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** wf48-impl-T-P2-23 (2026-12-12): the last refused declaration of the four JSON proof modules.

## Goal

`fixtures/apps/iterative-json-depth-guard.ts#exceedsJsonDepth` (real qadi's `DecodeDepthGuard.ts`, the iterative-stack idiom) is
still refused `TSL-E101` at 51:5: its explicit stack holds frames `{ readonly value: unknown; readonly depth: number }`, a record
that STORES an `unknown` value. T-P0-45 refuses every stored `unknown` by design ("a pass-through, not an inspection"). Either admit
this narrow shape soundly (a record field of the carrier type `TsLean.Unknown` that is only written from an `unknown` and read back
into an inspection: `Array.isArray(frame.value)`, `isPlainObject(frame.value)`, `for … of`/`Object.keys` on the narrowed read), so
the loop is extracted, translated (the `while` loop's local `partial_fixpoint` helper, `packages/translate/src/loops.ts`) and built;
or record, with evidence, why it must stay refused, and drop the proof follow-up with that reason.

## Why

T-P2-23 proved 40 of the 45 legacy JSON theorems over the emitted corpus; the 5 `IterativeJsonDepthGuard` loop theorems are blocked
only by this refusal (`.plan/reports/P2-proof-port/T-P2-23.md`, "IterativeJsonDepthGuard"). The legacy proofs were about a recursive
resynthesis of the loop (J5 in `.plan/reports/P2-proof-port/T-P2-11h.md`), which the port rules forbid; the proof must be over the
loop itself.

## Read first

- T-P0-45's task file and handoff ("Still refused", the stored-field E101 rows in `packages/front/test/unknown-inspection.test.ts`).
- `.plan/reports/P2-proof-port/T-P2-11h.md` (J2: sparse arrays, `for … of` visits holes; J3: cyclic input with an `Infinity` budget).
- `packages/translate/src/loops.ts`, `lean/TsLean/Loop.lean`, `lean/TsLean/Fixpoint.lean` (the `while` lowering).

## Acceptance criteria

- [ ] `v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth` leaves `refused` in `fixtures/golden/tsir/manifest.json` and is emitted
  in `lean/TsLeanCorpus/Apps/IterativeJsonDepthGuard.lean`; `lake build TsLeanCorpus` exits 0 — OR the handoff records why it
  stays refused and the proof follow-up is dropped with that reason
- [ ] a stored `unknown` that is NOT only re-inspected stays `TSL-E101` (the existing `stored`/`Holder` rows still fail), with a test
- [ ] regenerated TSIR goldens → Lean corpus → digest (R3), claims-part changes justified in the handoff
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The proof task needs the loop, not a recursive resynthesis: do not emit a recursive equivalent.
- Changing the emission of the other JSON modules breaks `proof/TsLeanProofs/Json*.lean` (T-P2-23); if it does, amend touches (§6.3)
  and keep those proofs green.

## Out of scope

- The five loop proofs (T-P2-119).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 orchestrator: status mirrored to blocked on main

- Status claimed → blocked (owner wf52-impl-T-P0-79 kept). The branch has been blocked since its handoff on T-P2-31; main still said `claimed`, so §3 rule 4 kept T-P2-31 (its blocker) from being claimed: a deadlock (wave 53).
- Unblocking condition unchanged: T-P2-31 done on main.
- T-P0-46, T-P0-76 and T-P0-77 now depend on T-P0-79 (same `unknown` code paths; see their wave 53 reports).
