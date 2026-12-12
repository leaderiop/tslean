---
id: T-P0-79
title: "Decide and implement the `unknown` pass-through in a stack frame: `iterative-json-depth-guard#exceedsJsonDepth` is extracted (or its refusal is recorded as final)"
phase: P0
lane: front
status: done
owner: wf54-impl-T-P0-79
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
  - "spec/components/016-construct-coverage.md"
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

- [x] `v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth` leaves `refused` in `fixtures/golden/tsir/manifest.json` and is emitted
  in `lean/TsLeanCorpus/Apps/IterativeJsonDepthGuard.lean`; `lake build TsLeanCorpus` exits 0 — OR the handoff records why it
  stays refused and the proof follow-up is dropped with that reason
- [x] a stored `unknown` that is NOT only re-inspected stays `TSL-E101` (the existing `stored`/`Holder` rows still fail), with a test
- [x] regenerated TSIR goldens → Lean corpus → digest (R3), claims-part changes justified in the handoff
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-12T16:40Z · wf52-impl-T-P0-79 (resumed by wf54-impl-T-P0-79) · in-progress → review
- Did (commits 80a92a456, 1987b3853, 2934ab3e7 on top of af16c5ff2):
  - (a) HOLDER records. A new module, `packages/front/src/unknown-holders.ts` (`holdsUnknown`), is `mentionsUnknown` that follows refs. `types.ts#mapPropertyField` maps a required field typed exactly `unknown` of an ANONYMOUS record (not an interface, an alias, an instance or a data class) to the carrier. An optional field, an interface or alias field, and a record holding a holder stay TSL-E101.
  - `lower/unknown-uses.ts` admits a holder only while it stays in the function's locals: an object literal; a local of the holder, of option(holder) or of a list of holders; `push`/`unshift`/`pop`/`shift`; an element read; `.length`; field reads. A `for…of` over a list of `unknown` is admitted. Everything else is refused, naming the use. `module.ts` checks module constants with `typeHoldsUnknown`.
  - (b) `expr.ts`: a property read of a carrier field is read at `unknownReadType`. `yieldsUnknownElements` and `Object.values` cover a carrier field.
  - (c) An unannotated `for…of` binding over such an iterable is the carrier (`unknownForOfBindingOf`).
  - (d) Translator: `shapes.ts#derivable` accepts the carrier. `codec.ts` refuses a codec for a record holding it (CodecRefused). `expr.ts` narrows a carrier field read with the `unknown` extractor.
  - Taking call (needed and not in T-P2-31): `const x = b.pop()/shift()` on an owned local builder. Front: `receiver-mutation.ts` `TAKING_MEMBERS`/`takingInitialiser`. Translator: `builders.ts` `TAKEN_ELEMENTS`, emitted as `let x := List.getLast? b` / `List.head? b`, then the rebinding.
  - (e) Spec: CCR-EL-301 in 008 rev 1.74 (E101 and E313 rows), 007 rev 1.22 (§4a *The taking call*) and README rev 1.302. R3 regenerated: TSIR goldens, Lean corpus, verify digest and report, qadi census, DRT pin.
- Acceptance: 1 ticked: `exceedsJsonDepth` is `extracted` in `manifest.json`, emitted to `TsLeanCorpus/Apps/IterativeJsonDepthGuard.lean`, and `lake build` is ok (check-step 75). 2 ticked: the negative rows are in `packages/front/test/unknown-holder-records.test.ts` (21 refused rows: E101/E303/E313); the existing `stored`/`Holder`/`Tagged` rows in `unknown-inspection.test.ts` still pass. 3 ticked: see the claims diff below. 4: `pnpm check` exits 0: deferred to §9 step 5.
- Claims diff (digest vs `main`):
  - summary: extracted/translated/built 313→316, declarations 375→377, extractionRefused 62→61.
  - register: a:trust ids renumbered, plus a new a:trust-49 (numberInput); no id removed.
  - theorems and verdict unchanged (697/697 PROVEN).
  - qadi census: `DecodeDepthGuard.ts#exceedsJsonDepth` is extracted (67→68), E313 5→4, E304 +1.
  - DRT pin: tsirHash changes only, plus a notRun entry for `exceedsJsonDepth` (no oracle: the carrier has no codec). check-step 80: 117 held, 0 rises, 0 stale.
- Pre-review gate (TMPDIR=$PWD/.tmp, load 6–22):
  - `npx vitest run packages/front` → 7997 passed, 6 failed:
    - 5 were lower-panic UNREACHED rows over `unknown-holder-records`. That fixture instantiates `Array#push` twice, so a panic in one declaration changes the shared external's params. Fixed by sweeping the new one-stack fixture `unknown-holder-panic` instead. Re-run `npx vitest run packages/front/test/lower-panic.test.ts` → 311 passed.
    - 1 was scale-sweep "10,000 interfaces…" (68 s under load 22, a load flake). Re-run alone → passed.
  - `npx vitest run packages/translate` → 3174 passed, 1 failed: the sourcemap totals. Updated in 2934ab3e7 (139 functions, 170 types, 61 refusals). Re-run → 24 passed.
  - `npx vitest run packages/cli` → 879 passed.
  - `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
  - Check-steps, one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step …`): 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps and 80-drt-pr all exit 0.
- Cheap gates:
  - `pnpm typecheck:packages` 0
  - `node scripts/check-front-hygiene.mjs` ok
  - `node scripts/check-plan.mjs` 0 (warnings: stale trackers, not edited on a branch; a touch overlap with T-P2-64 on `packages/front/test/**`, but the files are disjoint: no `mutation-*` file touched)
  - `gen-tsir-goldens --check` 52 identical; `gen-corpus-lean --check` 147 identical
  - `check-lean-axioms` TsLean, TsLeanCorpus and TsLeanProofs clean
  - spec `check-registries`, `check-links` and `check-ccr` OK
  - `git diff --stat main...HEAD` is within touches, plus `vitest.config.ts` (a SPAWNING_TESTS membership-only change)
- Implementer mutations (35, script `.tmp/mut/run.py`):
  - Killed by `unknown-holder-records.test.ts`: types optional/alias/nested/detached (M1, M2, M4, M5); uses params, option local, holder local, field read, `length`, element read (M10, by firstIsNull), call argument, list update, update member, literal slot, spread, list literal, forOf, holder definition (M16), expression statement (M17, by valuesAfterDrop, added); module const (M18); expr carrier read, for-of binding, property elements (M19–M21); taking initialiser (M24).
  - M23 (any taking member) killed by `local-builder-rebinding.test.ts`.
  - Translator M25–M30 killed by `unknown-holder-loop.test.ts`: pop↔head, rebinding before read, codec, derivable, field narrowing, taking let not registered.
  - M15b (forOf over any list) killed by holderIterated, added. M13b became moot: the slot rule was simplified, since a holder's other fields hold no `unknown`.
  - Survived:
    - M3 (interface not excluded): an interface's field is refused at the declaration anyway (holderInterface stays E101 at 105:1), so the guard is redundant.
    - M22 (any unannotated for-of binding is the carrier): equivalent on the suite. Only a binding with no declared type reaches it, and every other for-of binding has one.
- Regenerated artifacts:
  - fixtures/golden/tsir: 13 goldens plus the manifest.
  - lean/TsLeanCorpus: IterativeJsonDepthGuard(+Oracle, sourcemap), IterativeRoleNames.sourcemap, SchemaUnionWidening, Shapes.
  - `packages/cli/test/golden/corpus.report.digest.json`, `.reports/tsl/verify/report.json`, `.reports/tsl/census/qadi.json`, `.reports/tsl/drt/pr.json`.
- Flakes: scale-sweep "10,000 interfaces" (load). Baseline-only: none seen.
- Deviations:
  1. The taking `pop`/`shift` was implemented here (front, translator and spec 007 §4a), because T-P2-31 admits only the statement form and `const frame = stack.pop()` stayed E313.
  2. As a result, `iterative-role-names.ts` roleNames and flattenPermissions move from E313 to E304 (an identity-keyed `Set<Role>`). T-P0-75's premise changes: its pop part is delivered here. The planner should re-plan T-P0-75 and make it depend on T-P0-79.
  3. A stray holder decl (`Record_tagValue-…`) appears in the schema-union-widening golden and corpus, and its E101 span moved from 39:55 to 39:42. It is the same refusal, now at the result.
  4. Test expectations updated: externals-params (NO_PARAMETER pop/shift), value-sources census, ownership-integration, receiver-mutation corpus rows, translate sourcemap totals, and lower-panic FIXTURES (new `unknown-holder-panic`).
  5. Touches amended (§6.3): `spec/components/007-ownership-tier1.md` (the taking call is an EL-COMP-007 §4a rule), and `.reports/tsl/verify/report.json`, `.reports/tsl/census/qadi.json`, `.reports/tsl/drt/pr.json` (R3 outputs of the new extraction).
  6. `spec/components/016-construct-coverage.md` (outside touches): its UnknownKeyword row still says a record field typed `unknown` is E101. It needs a follow-up line naming the holder exception.
- Next: reviewer §9; full `pnpm check` at §9 step 5 or in the merge train.

### 2026-12-12T17:48Z · wf54-rev-T-P0-79 (reviewer) · review → in-progress (changes requested)
- Tree reviewed: branch head a7e775bca, based on `main` 990f78472 (main has not moved; no rebase needed). Tracker diff vs main: empty. `git diff --stat main...HEAD` inside touches (+ the SPAWNING_TESTS-only hunk).
- Re-run, independently (TMPDIR=$PWD/.tmp, load 8–11):
  - Acceptance 1: `manifest.json` no longer lists `v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth` as refused (main: TSL-E101); `lean/TsLeanCorpus/Apps/IterativeJsonDepthGuard.lean` emits it as a `TsLean.Loop.run` loop (not a recursive resynthesis), `let frame := (_root_.List.getLast? stack)` then `stack := (_root_.List.dropLast stack)`; `lake build TsLeanCorpus` → "Build completed successfully (76 jobs)", exit 0.
  - Acceptance 2/3: `npx vitest run` of unknown-holder-records, front+translate unknown-inspection, unknown-holder-loop, receiver-mutation, local-builder-rebinding, tests/vitest-projects → 7 files, 190 passed. `gen-tsir-goldens --check` 52 identical; `gen-corpus-lean --check` 147 identical.
  - Cheap gates: `pnpm typecheck:packages` 0; `check-front-hygiene` ok; `check-plan` 0; spec check-registries/links/ccr 0; `check-lean-axioms TsLeanCorpus` clean.
- Throwaway probes at `extractProgram` / translate+Lean (`.tmp/rprobe`, gitignored): holder converted to `unknown` (`const u: unknown = fr; return u`, `return fr` at an `unknown` result) is extracted by the front end and refused loudly by the translator (TSL-E512, "an opaque type has no conversion"); same as `main` for any record → `unknown` (pre-existing, not this task's). Holder via alias-array param, union member, tuple param, fn param/result, `| null` local, class field, `f?.value`, `Array.prototype.pop.call`, nested record: all refused.
- Reviewer mutations (22 run; independent of the implementer's list): killed R2 (for…of always admitted), R22 (detached mapper without refs), R26 (holdsUnknown map branch), R30 (translator carrier-field narrowing off). Equivalent on reachable inputs (the type mapper or another check refuses first; probed): R4 (holderOf `every`), R6 (taking call `indirect`), R10 (carrierField under `?.`), R17/R17b (for…of binding annotation / `for await`), R18/R18b (unknownSlot instance / dataClass), R20 (option `none`), R21 (holder slot optional), R23 (caught holds→mentions), R24/R25 (holdsUnknown alias/union, no change on probes), R29 (taken read with args). Survivors that change behaviour, with no killing test:
  - R27: `unknown-holders.ts` `case "tuple"` → `return false`: `export const tupleParam = (t: [{ readonly value: unknown }, number]): number => t[1]` goes from refused TSL-E101 to **extracted** (a holder crossing the parameter boundary inside a tuple).
  - R28: `unknown-holders.ts` `case "fn"` → `return false`: `export const fnParam = (g: (fr: { readonly value: unknown }) => number): number => 1` goes from refused TSL-E101 to **extracted** (a holder in a callback's parameter type at the boundary).
  - R11: `unknown-uses.ts#holderListUpdate` without `isHolderList(receiver.type, w)`: `(v: unknown): unknown[] => { const xs: unknown[] = []; xs.push(1); return xs }` goes from refused TSL-E101 (receiver of the external `push`) to **extracted**.
  - R16 (nit): `shapes.ts#derivable` `case "opaque"` → `return true` survives the translate tests above and `gen-corpus-lean --check` (147 identical): nothing pins that a non-carrier opaque field keeps a record from deriving `Repr, BEq`.
- Verdict: changes requested. PROTOCOL §7 (implementer mutations: each new guard/branch/refusal needs a killing test or an equivalence argument) is not met for the new `holdsUnknown` module and `holderListUpdate`; these are the refusals that keep a holder from leaving the function (the E101 row's "every other use … stays refused" claim), so a silent regression there would admit a stored `unknown` at a boundary.
- Findings (checklist):
  - [ ] F1. Add refused rows to `packages/front/test/unknown-holder-records.test.ts` (fixture `refused.ts`) that kill R27 and R28: a parameter (or result) whose TUPLE type holds a holder record, and one whose FUNCTION type's parameter or result holds a holder record; each `TSL-E101` with its located message. Re-run the two mutations and record `mutation → killing test`.
  - [ ] F2. Kill R11: a row pinning that a `push`/`unshift` on a local `unknown[]` (not a holder list) is not admitted by the holder-list rule (e.g. the `unknownListPush` shape above stays TSL-E101 "the receiver of the external `x:es/Array#prototype.push`"), or argue equivalence in the handoff if the T-P0-45 policy actually wants it admitted (then it is a spec change, not a silent one).
  - [ ] F3. Give the remaining `holdsUnknown` branches (alias, union, option, set/array, lib args) either a killing row or a one-line equivalence argument each in the handoff (R24/R25 showed no change on the reviewer's probes).
  - [ ] F4 (nit). Pin R16: a translate test that a record with a non-carrier opaque field is not `deriving Repr, BEq` (or justify as loud-only: a wrong derive fails `lake build`).
  - [ ] F5. Deviation 6: `spec/components/016-construct-coverage.md`'s UnknownKeyword row now contradicts 008 rev 1.74. Either amend touches (§6.3; 016 is not in any other active task's touches as far as this review saw) and update the row citing CCR-EL-301, or file the follow-up task by the §6 step 5 snippet (a plan commit on `main`); "needs a follow-up" in the handoff alone is not filing. Same for deviation 2 (T-P0-75 re-plan / depends_on T-P0-79): file or record it for the orchestrator explicitly.
- Not run (bounce, §9 order): rebase, R4, pre-merge gate; whole-package vitest suites (implementer's log not relied on). Next review: steps 1–4 on the new diff, the finding-specific mutations (R11, R16, R27, R28), then the pre-merge gate.
- baseline-only: n/a (no full gate run). Load 8–11 throughout.

### 2026-12-12T19:20Z · wf54-impl-T-P0-79 · in-progress → review (review fix F1–F5)
- Did (test, fixture and spec changes only; no source change):
  - F1/F3: `packages/front/test/fixtures/unknown-holder-records/refused.ts` gains six boundary rows, each refused TSL-E101 at the declaration with its located message, pinned in `unknown-holder-records.test.ts`: `tupleParam` (tuple, 122), `fnParam` (fn parameter, 124), `fnResult` (fn result, 126), `holderOptionParam` (option, 128), `holderSetParam` (`ReadonlySet`, 130), `holderLib` (a member-less generic interface `Handle<T>`, mapped as `lib:ts/Handle#type` with its argument, 135; `Handle` itself is TSL-E122 at 133, untested).
  - F2: `unknownListPush` (141): `push` on a local `unknown[]` stays TSL-E101 "the receiver of the external `x:es/Array#prototype.push`". The T-P0-45 policy refuses a stored `unknown` (an element of a list it is put into), so the refusal is the intended behaviour, not a spec change.
  - F4: `packages/translate/test/unknown-holder-loop.test.ts` gains a `derivable` table: the carrier → true, another opaque (`lib Date`) → false, a holder record → true, a record with a non-carrier opaque field → false. (The existing row `[{ k: "opaque" }, false]` in `mutation-emit-shapes.test.ts` already kills R16 too; the reviewer's run did not include that file.)
  - F5 (deviation 6): touches amended (§6.3) with `spec/components/016-construct-coverage.md` (no other active task lists it; checked the touches of every claimed/in-progress/review/blocked task on `main`). Its `UnknownKeyword` row names the holder exception; revision 1.12 with a CCR-EL-301 Change History entry; `spec/README.md`'s CCR-EL-301 entry now also names EL-COMP-016 revision 1.12.
  - F5 (deviation 2): filed on `main` as plan commit 7a86e15af (`plan(tasks): T-P0-75 depends on T-P0-79 …`, under the §5 lock, both trackers regenerated, `--check-trackers` 0): T-P0-75 `depends_on` += T-P0-79 and a handoff note stating that its pop/push part is delivered here (roleNames / flattenPermissions move E313 → E304) and that its Goal and acceptance need the planner's rewrite once T-P0-79 is done.
- Mutations (script in the agent's scratch dir; each applied to the source, the named test file run, restored; `git status` clean of src afterwards):
  - R27 `holdsUnknown` `case "tuple"` → false → killed by `unknown-holder-records.test.ts` "tupleParam is refused TSL-E101 at line 122".
  - R28 `case "fn"` → false → killed by fnParam (124) and fnResult (126). Split: fn params only dropped → killed by fnParam; fn result only dropped → killed by fnResult.
  - `case "array"` → false → killed by holderSpread (58), holderListReturned (62), holderIterated (117).
  - `case "set"` → false → killed by holderSetParam (130; it turns TSL-E304).
  - `case "option"` → false → killed by holderOptionParam (128).
  - `case "lib"` → false → killed by holderLib (135).
  - R11 `holderListUpdate` without `isHolderList(receiver.type, w)` → killed by unknownListPush (141).
  - R16 `shapes.ts#derivable` `case "opaque"` → true → killed by unknown-holder-loop.test.ts "another opaque type → false" and "a record with a non-carrier opaque field → false".
  - Equivalent on every reachable input (survive, with the reason):
    - `case "alias"` (decl alias) → false: the front end never declares a `TsirTypeDecl` of kind `alias` (`rg 'k: "alias"' packages/front/src` finds only readers), and `holdsUnknown` is only called over front-end declarations; an aliased object type (`type Box = { value: unknown }`) is refused by the type mapper at its field (holderAlias, 41).
    - `case "union"` (decl union) → false: a union variant record with an `unknown` field is refused by the type mapper at the member (probe `{ k: "a"; value: unknown } | { k: "b" }` param: "union … is refused, member a, field value", TSL-E101), so no union declaration whose variant holds the carrier exists.
    - `case "map"` key half → value only: a record map key is refused TSL-E113 by the type mapper first (probe `ReadonlyMap<{ value: unknown }, number>` param and `new Map<{ value: unknown }, number>()` local: both TSL-E113); the value half is killed by holderInMap (17, R26).
- Pre-review gate (TMPDIR=$PWD/.tmp, load 5–14):
  - `npx vitest run packages/front` → exit 0, 130 files, 8010 passed.
  - `npx vitest run packages/translate` → exit 0, 172 files, 3179 passed.
  - Check-steps: none whose input changes (test fixtures under `packages/*/test`, the two derivable rows and spec prose: no refusal code, extraction outcome, TSIR, translator output or Lean input of the corpus changes); `gen-tsir-goldens --check` → 52 byte-identical.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (warnings: stale trackers on the branch, the known T-P2-64 `packages/front/test/**` glob overlap with disjoint files); `spec/scripts/check-registries.mjs`, `check-links.mjs` → 0; `check-ccr.mjs` → 298 registered, 298 cited, OK.
- Acceptance: unchanged from the previous entry (1–3 ticked; 4 "`pnpm check` exits 0" deferred to §9 step 5 / the merge train).
- Tree: branch still based on `main` 990f78472 (main has since moved by unrelated commits plus 7a86e15af, which touches only T-P0-75 and the trackers); not rebased, the reviewer rebases at §9 step 5. No tracker edited on the branch.
- baseline-only: n/a (no full gate). Flakes: none.
- Findings: [x] F1 [x] F2 [x] F3 [x] F4 [x] F5.


### 2026-12-12T20:10Z · wf54-rev-T-P0-79 (reviewer) · review → review (approved (train))
- Re-review of the F1–F5 fix (commit ca51a9e4a, rebased as 414f965ea). Rebased the branch onto `main` 62f5779fa (clean, no conflict; main's new commits touch only plan files, `scripts/mutation-runner.mjs` and `tests/mutation-runner.test.ts`, none an input of this task). Tracker diff vs main: empty. `git diff --stat main...HEAD` inside touches (016 added by the §6.3 amendment; `vitest.config.ts` hunk is SPAWNING_TESTS membership only).
- §9 step 1, deviations judged: 1 (016 touch amendment) accepted: the UnknownKeyword row now agrees with 008 rev 1.74, CCR-EL-301 cited in 016's Change History and README. 2 (plan commit 7a86e15af) verified on `main`: T-P0-75 `depends_on` includes T-P0-79, re-plan note present. 3, 4 accepted.
- Acceptance re-run (TMPDIR=$PWD/.tmp, load 8–21):
  - 1: `git show main:fixtures/golden/tsir/manifest.json | grep -c exceedsJsonDepth` → 1; on the branch → 0 (no longer refused); `def exceedsJsonDepth (root : TsLean.Unknown) …` in `lean/TsLeanCorpus/Apps/IterativeJsonDepthGuard.lean`; `lake build TsLeanCorpus` → "Build completed successfully (76 jobs)", exit 0.
  - 2: `npx vitest run packages/front/test/unknown-holder-records.test.ts packages/translate/test/unknown-holder-loop.test.ts packages/translate/test/mutation-emit-shapes.test.ts` → 3 files, 99 passed.
  - 3 / reviewer duty R4 (after rebase): `gen-tsir-goldens.mjs` → 52 written, `gen-corpus-lean.mjs` → 147 written, `pnpm ts-lean verify --gate --report … --digest …` → exit 0, verdict pass, 697/697 PROVEN; `git status` clean afterwards (no regeneration commit needed). Claims part vs `main`: summary built/extracted/translated 313→316, declarations 375→377, extractionRefused 62→61; register: a:trust ids renumbered (19/26/5/9) and a:trust-49 added, no id removed; theorems and verdict unchanged. Matches the implementer's justification.
  - 4: "`pnpm check` exits 0" left to the merge train (§9.1).
- §9 step 3, finding-specific and independent mutations (script in the reviewer's private scratch dir; each applied, the three files above run, source restored; `git status` clean):
  - R27 tuple → killed (tupleParam); R28 fn → killed (fnParam, fnResult); R28a params only → killed (fnParam); R28b result only → killed (fnResult); set → killed (holderSetParam); array → killed (holderSpread, holderListReturned, holderIterated); option → killed (holderOptionParam); lib → killed (holderLib); map value → killed (holderInMap); record fields → false → killed (25 rows); R11 `holderListUpdate` without `isHolderList` → killed (unknownListPush); R16 `derivable` opaque → true → killed (unknown-holder-loop "another opaque type", "a record with a non-carrier opaque field", and mutation-emit-shapes).
  - R38 ref cycle → true: survives the three files, killed by `packages/front/test/recursive-types.test.ts` (5 rows: a self-recursive interface would be refused E101).
  - Equivalent survivors: R31 fn `throws` branch → false (the type mapper builds every `fn` type with `throws: null`, `types.ts` l. 2964; `throws` is set only on declared functions, `throws.ts`); R37 map key half dropped (a map key must be primitive, TSL-E113 at `types.ts` l. 1580/2412/2435, so a key never holds a holder; a bare `unknown` key is caught by `mentionsUnknown` before the switch). The implementer's alias/union equivalence arguments stand as recorded.
- Pre-merge gate on the rebased tree (load 8–21):
  - `npx vitest run packages/front` → exit 0, 130 files, 8010 passed.
  - `npx vitest run packages/translate` → exit 0, 172 files, 3179 passed.
  - `npx vitest run packages/cli` → exit 0, 31 files, 879 passed.
  - `npx vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-drt-pr (0 divergences), 80-lake-oracle → each exit 0.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (warnings: stale trackers on the branch; active touch overlaps T-P0-79 `packages/front/test/**` with T-P2-64 (disjoint files) and with T-P2-121, see Open); `gen-tsir-goldens --check` 52 identical; `gen-corpus-lean --check` 147 identical; spec `check-registries`, `check-links` → 0, `check-ccr` 298/298 OK; `check-lean-axioms TsLeanCorpus` clean.
- Findings F1–F5: all resolved and verified.
- Open (for the orchestrator): T-P2-121 (claimed after this task) lists `packages/front/test/lower-panic.test.ts` and `receiver-mutation.test.ts`, which this branch changes (+4 and 20+/17−); whichever lands second rebases over the other.
- Flakes: none. baseline-only: n/a (no full gate; the train runs it).
- Verdict: approved (train).
train: ready

### 2026-12-12T20:25Z · wf54-train-2 (merge train §9.1) · review → done
- Train wf54-train-2 (boarded alone: T-P0-79 at 8c28e2909, already on `main` 62f5779fa; stack worktree `../tsl-train-wf54-2`, detached). Stack applied cleanly (fast-forward, no rebase needed).
- R4 on the stack top: `gen-tsir-goldens.mjs` → 52 written, `gen-corpus-lean.mjs` → 147 written, `pnpm ts-lean verify --gate --report … --digest …` → exit 0, verdict pass, TSL-C3 215/320 (67.19 %); `git status` clean, no regeneration commit.
- full gate: train wf54-train-2, `pnpm check` exit 0 ("run-check: all steps passed"; vitest 1 failed | 477 passed files, the only failures the 3 known KNOWN-FAILURE `evaluate-decision.differential` tests). baseline-only: yes. Load 10–30 during the run. Flakes: none.
- Acceptance 4 ticked from this run. Status done.
