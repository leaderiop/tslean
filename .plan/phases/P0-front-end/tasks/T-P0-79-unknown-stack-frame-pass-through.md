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
depends_on: [T-P0-45, T-P2-31]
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
  - "spec/components/007-ownership-tier1.md"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/drt/pr.json"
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

### 2026-12-12T12:20Z · wf52-impl-T-P0-79 · in-progress → blocked (on T-P2-31)
- Did: no code change. Investigated the refusal with throwaway probes in the worktree (`.tmp/probe/`, gitignored; driver: `extractProgram(<tsconfig>)` from `packages/front/src/extract.ts`, printing every outcome and diagnostic). The task's premise ("blocked only by this refusal", T-P2-23 report) is wrong: TSL-E101 is only the FIRST refusal of `exceedsJsonDepth`; two more front-end gaps and a receiver-mutation refusal stand behind it, and the last one is another task's capability (PROTOCOL §10, blocked by another task).
- Evidence (each probe run on the fixture's lines 45–66, one change at a time, `packages/front/src/types.ts` restored afterwards; `git status` clean):
  1. As is: `TSL-E101` at 7:5 (the stack's element type `{ readonly value: unknown; readonly depth: number }`, `types.ts#mapPropertyField`: "`unknown` in field `value`: a record that stores an `unknown` value passes it through"). Same as `manifest.json` (51:5 in the fixture).
  2. With both `mapPropertyField` E101 guards commented out: `TSL-E305` at `stack.push({ value: item, depth: frame.depth + 1 })` (line 58 of the fixture): `item` iterates `frame.value` narrowed by `Array.isArray` to `any[]`, so the literal's checker type is `{ value: any; depth: number }`, which the detached mapper does not map, and `call-flows.ts#relateUnmapped` has no rule for an object-literal argument against a record parameter (residual R9b, "a type an argument the mapper does not map cannot be related to").
  3. With (2) worked around (`const c: unknown = item`): `TSL-E305` at `Object.keys(frame.value)` (line 60): a property read of a field typed `unknown`, narrowed by `isPlainObject` to `Record<string, unknown>`, is not read at the carrier (`expr.ts#unknownReadType` covers locals declared `unknown`, not fields), so the `Object.keys:unknown` form is not selected and the `{}` parameter is related as an ordinary call.
  4. With (3) worked around too (`const v: unknown = frame.value`, then `Array.isArray(v)` / `isPlainObject(v)` / `Object.keys(v)` / `v[key]`): `TSL-E313` at `stack.pop()` "`Array#pop` mutates its receiver, the local `stack`… (and 2 more in this declaration)" (the two `stack.push`). The same loop with no `unknown` at all (`{ readonly value: number; readonly depth: number }` frames, `root: readonly number[]`) is also refused `TSL-E313` at `stack.pop()`: a receiver-mutating built-in on a local is refused whatever it holds (T-P0-47, `receiver-mutation.ts`), and the `while` loop over an explicit stack needs `pop`/`push` on an owned, non-escaping local emitted as a rebinding. That is **T-P2-31** (todo; "emit `push`/`unshift`/`pop`/`shift`/`splice` … on an owned, non-escaping local as a rebinding, narrowing TSL-E313"), whose touches (`packages/translate/src/**`, `receiver-mutation.ts`) also overlap this task's. T-P0-75 (the same `while (stack.length > 0) { stack.pop() … }` idiom in `iterative-role-names`) waits on the same capability.
- Why blocked and not "refusal final": the stored `unknown` in a frame record can be admitted soundly (the frame never crosses a boundary; every read of `frame.value` is re-inspected), so recording the refusal as final would be false and would wrongly drop T-P2-119; but the Goal (the loop extracted, translated by `loops.ts` and built, so T-P2-119 proves over the loop itself) cannot be reached or validated end to end until T-P2-31 lands, and implementing the frame-record admission now would ship a translator path (a Lean structure with a `TsLean.Unknown` field: `Unknown` derives only `Repr, BEq, Inhabited`, no `DecidableEq`) that no corpus declaration exercises, on files T-P2-31 rewrites.
- Acceptance: none ticked (1: the declaration stays refused, now known to need T-P2-31; 2–3: no change made; 4: `pnpm check` deferred to §9 step 5).
- Tree: branch head = `main` 015981660 + the in-progress and this blocked commit (task file only). `git diff --stat main...HEAD` → only this task file.
- Baseline-only: n/a (no code change). Probes: the four above. Regenerated artifacts: unchanged. Flakes: none. Load 9–13 throughout.
- Deviations: 1. `depends_on` += T-P2-31 (on this branch, as T-P0-74 did for T-P4-17; it reaches `main` with the task file).
- Open: no new task filed: T-P2-31 already exists and covers the blocker. The two E305 gaps (2, 3) are this task's own scope and are listed for the resumer.
- Next (when T-P2-31 is done): rebase onto `main`, re-run the probe on the fixture; expected remaining work, all inside touches: (a) `types.ts`: admit a field typed exactly `unknown` in an anonymous record (named interfaces and aliases such as `Holder`, `Tagged` stay TSL-E101), and `unknown-uses.ts`: refuse such a record wherever it crosses a boundary (parameter, result, module constant, Map/Set element; `admittedShape` must follow the `ref`), admit an object-literal field of the carrier at it, keep every other use refused; (b) `unknownReadType` for a property read of a carrier field (narrowed by `Array.isArray` / a user predicate), so `for … of frame.value`, `Object.keys(frame.value)` and `frame.value[key]` are inspections at the carrier; (c) the `any`-typed element of a narrowed carrier list stored into the frame literal (gap 2): type the `for … of` binding as the carrier as `unknownCallbackParam` does for callbacks, or relate an object-literal argument field-wise in `call-flows.ts`; (d) translator: the frame structure's instances without `DecidableEq`; (e) spec 008 E101 row + CCR-EL-301 (reserved in the claim commit), goldens → Lean corpus → digest, qadi census (`DecodeDepthGuard.ts`) and the DRT pin (amend touches §6.3 for `.reports/tsl/census/**` and `.reports/tsl/drt/pr.json`). Acceptance 2's negative rows (`stored`, `Holder`, `Tagged`) must keep failing.

### 2026-12-12T13:05Z · wf52-impl-T-P0-79 (resumed by wf53-impl-T-P0-79) · blocked → blocked (still on T-P2-31)
- Did: no code change. Checked the blocker on `main` 015981660: `.plan/phases/P2-translator/tasks/T-P2-31-local-builder-rebinding.md` is `status: todo`, `owner: null` (no branch or worktree for it). Not rebased: `main` has not moved since the claim (branch base = 015981660).
- Acceptance: none ticked (unchanged from the previous entry).
- Next: unchanged (previous entry's "Next" list (a)–(e), to run once T-P2-31 is `done` on `main`).

### 2026-12-12T14:00Z · wf52-impl-T-P0-79 (resumed by wf54-impl-T-P0-79) · blocked → in-progress
- T-P2-31 is `done` on `main` (990f78472). Rebased the branch onto `main` 990f78472 (task-file conflicts only, both handoff entries kept). Unblocked; resuming the "Next" list (a)–(e).
