---
id: T-P2-117
title: "A truthiness test over an option fails to elaborate as an `if` condition after a `some`-reassignment (Bool not coerced to Prop)"
phase: P2
lane: translate
status: done
owner: wf48-impl-T-P2-117
claimed_at: "2026-12-12T03:21:22Z"
size: S
priority: normal
depends_on: [T-P2-116]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "packages/translate/test/fixtures/option-truthiness-if/**"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
kpis: [TSL-C1]
adrs: []
evidence: []
---

# T-P2-117 — Option truthiness as an `if` condition

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Found by:** T-P0-61 review F2 audit (wf43-impl-T-P0-61, 2026-12-10).

## Goal

Every `if <test> then do … else do …` the translator emits elaborates in Lean whatever statements precede it: a `Bool` test is always a well-typed `if` condition.

## Why

`a || e` whose left operand is an `option` and whose result needs a fallible `getDM` (a value position typed `number`) emits a monadic `let or_2 ← if (match or_l_1 with | some v => (match v with | TsLean.JsNum.int 0 => false | TsLean.JsNum.nan => false | _ => true) | none => false) then do …` (`truthiness`, `packages/translate/src/expr.ts` ~1173, and `conditionalBinding` ~344). When the same mutable was reassigned just before with a `some (TsLean.Logic.nullish …)` value, Lean rejects the module:

```text
error: Application type mismatch: The argument
  match or_l_1 with | some v => … | none => false
has type Bool but is expected to have type Prop
in the application @ite (JsResult ε (List JsNum)) (match or_l_1 with …)
```

The `Bool`-to-`Prop` coercion is not inserted for the `match` term there (the same shape compiles when the preceding reassignment is `if present then some x else none`). The failure is loud (the module does not elaborate), never a wrong value. Repro (no T-P0-61 form; loops tsconfig: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`):

```ts
export const reassignedOr = (x: number, present: boolean): number[] => {
  let q: number | undefined = present ? x : undefined
  q = (q ?? 7) as number | undefined
  const w = q || 5
  return [w]
}
```

Node: `(3, true)` → `[3]`, `(0, true)` → `[5]`, `(3, false)` → `[7]`. The T-P0-61 form `q ??= 7; const w = (q ||= 5)` reaches the same emission (its left operand is the local typed with its declared `option` type), so it fails the same way until this lands.

## Read first
- `packages/translate/src/expr.ts` `truthiness`, `conditionalBinding`, `case "logic"` (`or`/`and` with a fallible side)
- T-P2-116 (the `some v` binder at the same site; this task depends on it to avoid a conflicting edit)
- `packages/translate/test/support/lean-probe.ts`

## Deliverables
- the emitted `if` condition of a `Bool` test is unambiguous to the elaborator (e.g. `if (<test>) = true then`, or a `Bool`-typed ascription `((<test> : Bool))`), at every emission site of `conditionalBinding` and the pure `if … then … else` for a truthiness test
- `packages/translate/test/option-truthiness-if.test.ts`: the repro above and the `??=`/`||=` form, compiled by the real Lean with Node-checked `#guard` rows (present, absent, 0, NaN)

## Acceptance criteria
- [x] the repro elaborates and its `#guard` rows agree with a fresh Node run — `npx vitest run packages/translate/test/option-truthiness-if.test.ts` → exit 0
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0 (or every corpus change is justified)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Keep the emitted text of every other construct byte-identical; the corpus is a regenerated artifact (§8).

## Out of scope
- The binder names (T-P2-116).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T04:10Z · wf48-impl-T-P2-117 · in-progress → review
- Did: an option's truthiness test is now `(_root_.Option.any (fun present_N => <payload test>) <term>)` (`packages/translate/src/expr.ts`, new `optionTest`, used by `truthiness`'s `option` case and `landedTest`'s `inOption`), instead of `(match <term> with | some present_N => <payload test> | none => false)`. New `packages/translate/test/option-truthiness-if.test.ts` + fixture `packages/translate/test/fixtures/option-truthiness-if/`: the task's repro (`reassignedOr`), the T-P0-61 form `q ??= 7; q ||= 5` (`assignOr`), the same `||` without the reassignment (`plainOr`), and the other sites the same test reaches after the same reassignment: an `if` statement (`reassignedIf`), a pure `? :` (`reassignedTernary`), a `? :` with a fallible arm (`reassignedTernaryM`) and `!q` (`reassignedNot`). Real Lean, 28 `#guard` rows from a fresh Node run (present, `0`, `NaN`, absent for each), a text test of each site, and a control guard Lean must reject. Red on the branch base (commit 92a90b30: `Probe.lean:54:18: error: Application type mismatch … has type Bool but is expected to have type Prop`), green after 0140f9d3. Test classified in `vitest.config.ts` `SPAWNING_TESTS` (membership-only, §8).
- Deviation 1 (the fix's form; keeps the Goal): the Deliverables propose making the `if` condition explicit (`if (<test>) = true then` or `((<test> : Bool))`). Evidence that neither works: I tried both in the real Lean on the emitted repro (and on the ascription, the whole probe). Both fail: `typeclass instance problem is stuck … Decidable ((match or_l_1 with …) = true)`. Ascribing the discriminant (`match (or_l : Option TsLean.JsNum) with`), the motive (`match (motive := Option TsLean.JsNum → Bool) …`) or the reassigned value (`q := ((some …) : Option TsLean.JsNum)`) also fails. A matrix of variants isolated the trigger: an `if` condition that is a `match` with a `match` nested in its `some` arm, after the option was reassigned with a constructor value (`q := some …`; `q := if present then some x else none` elaborates). The `nullish` class is not involved: `q := some (int 7)` fails the same way. Elaborating forms: a flat `match`, a single-level `match` (a number's truthiness over a reassigned local, the `typeofUnion` truthiness with nested arms), `Option.any (fun p => …) q`. So the fix is at the test term's source: an application whose `Bool` type comes from its head, with no nested `match` for Lean to postpone. It reaches every position at once (`stmt.ts` `if`/ladder/loop tests through `testDoc`, the pure `leanIf`, `conditionalBinding`, `!`), so `stmt.ts` and `print.ts` (outside touches) did not need an edit. I also confirmed that the statement `if`, the pure ternary and the monadic ternary failed on the base after the same reassignment (scratch probe, not committed); the new test now covers them.
- Deviation 2 (§6.3 scope amendment): `touches` gains the probe fixture `packages/translate/test/fixtures/option-truthiness-if/**` (the real-Lean test needs a front-end-extracted source, as T-P2-116's did); five tests that pinned the old `match` text (`nullish-binder`, `truthiness`, `mutation-expr-s03/s06/s07`), rewritten mechanically by a paren-balanced transform (old form → `Option.any`, nothing else; `nullish-binder`'s fresh-binder test also accepts the `Option.any` binder and now forbids `fun v =>`); and `lean/TsLean/Examples/EmittedLoops.lean` (pinned by check-step 53, regenerated with `node --experimental-strip-types scripts/gen-loop-examples.mjs`: 5 lines, the `||` tests of `optOrAssign`, `optKeyOrAssign`, `optComputedKeyAssign`; no fresh name moved; no proof in `EmittedLoopProofs.lean`/`proof/` names these defs). No claimed/in-progress/review task touches any of these paths (checked on main at amendment time). The Lean corpus is byte-identical (it contains no option truthiness test), so the digest and the regenerated artifacts are unchanged.
- Acceptance:
  - `npx vitest run packages/translate/test/option-truthiness-if.test.ts` → exit 0, 4/4 passed (real Lean ran; 28 Node-checked guards).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "142 corpus files byte-identical" (no corpus change).
  - `pnpm check` exits 0 → deferred to §9 step 5 / the merge train (§9.1). No §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, `lakefile.toml`, `lean-toolchain`, `schema.ts`; the `vitest.config.ts` change is membership-only.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0 (652 tasks valid, 1 warning: stale tracker, by design on a branch); `gen-corpus-lean --check` exit 0; `gen-tsir-goldens --check` exit 0 ("51 goldens byte-identical"); `gen-loop-examples --check` exit 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/option-truthiness-if.test.ts` exit 0 (11 passed). Determinism: re-running `gen-loop-examples.mjs` leaves the tree clean.
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 168 files, 3147 tests passed (load 8.4). Check-steps, one module at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`, sequential, load 6.3-7.7): 50-lake-tslean, 51-lake-tslean-tests, 52-lake-tslean-examples (incl. `check-lean-axioms` TsLean.Examples: clean), 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 81-lean-scenarios, 80-drt-pr: all exit 0. 71-census-freshness, 72/73 are not affected (no refusal code, no extraction outcome, no TSIR change; goldens `--check` byte-identical).
- Implementer mutations (each applied to `expr.ts` alone, 6 affected test files run, then restored), all killed:
  - M1 `optionTest` back to the nested `match` (both sites) → option-truthiness-if "every probe elaborates…" (real Lean: Application type mismatch) + its text test, truthiness, mutation-expr-s03/s06/s07 (12 failed).
  - M2 only `truthiness`'s option case back to the nested `match` → option-truthiness-if "every probe elaborates…" (real Lean: `Probe.lean:105:17`/`112:21` Application type mismatch, the `if` statement and ternary probes) + text tests (7 failed).
  - M3 only `landedTest`'s `inOption` back to the nested `match` → option-truthiness-if "every probe elaborates…" (real Lean: Application type mismatch, the `||` probes) + mutation-expr-s03/s07, truthiness (8 failed).
  - M4 `Option.any` → `Option.all` (an absent option truthy) → option-truthiness-if, nullish-binder and truthiness real-Lean guards + text tests (15 failed).
  - Survivors: none.
- `git diff --stat main...HEAD`: 12 files, all inside the amended `touches` plus the `SPAWNING_TESTS` membership hunk; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.
- baseline-only: n/a (no full run by the implementer, §7).
- Reviewer notes: (1) `lean/TsLean/Examples/EmittedLoops.lean` is an existing file under `lean/TsLean/**`, so under §9 the DRT-mutation sampling exception applies if a DRT mutation run is an acceptance command (it is not one here). (2) the emitted text of every construct other than an option's truthiness test is unchanged; the corpus is byte-identical.
- Open: none.


### 2026-12-12T05:00Z · wf48-rev-T-P2-117 · review (approved, train)
- Verdict: approved (train). §9.1 names the train for this wave; status stays `review`; no full gate run and no merge by the reviewer (the train's full gate ticks "`pnpm check` exits 0").
- Step 1 (diff): 12 files, all inside the amended `touches` plus the membership-only `SPAWNING_TESTS` hunk in `vitest.config.ts` (§8). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. `optionTest` is the only source change (both option-truthiness sites, `truthiness` and `landedTest`); no other `| none => false` emission is left in `packages/translate/src`. The depends_on T-P2-116 is `done`. No in-flight task (claimed/in-progress/review on main) touches any path in `touches`.
- Deviation 1 (fix form) reproduced and accepted: with `optionTest` swapped for the Deliverables' `((match …) = true)` the real Lean fails (`Probe.lean:54:15`, `105:14`, `112:18`: "typeclass instance problem is stuck"); with `((match … : Bool))` it fails (`105:17` Application type mismatch, `112:18` stuck). `Option.any` meets the Goal at every `if` site at once and keeps ECMA ToBoolean (absent → false). Deviation 2 (scope amendment): justified; EmittedLoops.lean changes exactly 10 diff lines (5 tests), regenerated by `gen-loop-examples.mjs`, re-running it leaves the tree clean.
- Step 2 (acceptance, re-run): `npx vitest run packages/translate/test/option-truthiness-if.test.ts` → exit 0, 4/4; with main's `expr.ts` it fails (2 tests; real Lean "Application type mismatch" at Probe.lean 54/78/94/105/112), so the test is red on the base. `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 142 files byte-identical. `pnpm check` → the train's (§9.1).
- Step 3 (independent mutations of `optionTest`, run against option-truthiness-if, truthiness, nullish-binder real-Lean tests), all killed:
  - `(_root_.Option.isSome t)` (payload test dropped: present 0/NaN truthy) → option-truthiness-if "every probe elaborates…", nullish-binder and truthiness real-Lean guards (3 failed).
  - payload test negated `fun p => !<test>` → the same 3 + both control tests (5 failed).
  - `(… || true)` (absent truthy) → the same 3 (3 failed).
  - Survivors: none. The control guard proves the `#guard` rows are not vacuous.
- Step 4 (cheap gates, on the rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0 (653 tasks valid, 3 warnings: stale tracker on a branch by design, a T-P2-100/T-P4-17 spec/README.md overlap not ours); `gen-tsir-goldens --check` 51 byte-identical; `gen-corpus-lean --check` 142 byte-identical; `gen-loop-examples --check` exit 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/option-truthiness-if.test.ts` 11 passed.
- Step 5 (pre-merge gate): rebased onto main 7df08595 (plan commits only, clean). R4: the task lists no D-11 regenerated artifact; the TSIR goldens and Lean corpus `--check` are byte-identical, so the digest inputs are unchanged. `npx vitest run packages/translate` → exit 0, 168 files, 3147 tests passed. Check-steps, one module at a time: 50-lake-tslean, 51-lake-tslean-tests, 52-lake-tslean-examples, 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 81-lean-scenarios, 80-drt-pr: all exit 0. Load: 16.66 15.41 12.13.
- DRT mutation: not an acceptance command of this task (the `lean/TsLean/**` exception does not apply).
- baseline-only: n/a (no full run; the train's full gate decides).
train: ready

### 2026-12-12T04:26Z · wf48-train-1 · review → done
- full gate: train wf48-train-1, `pnpm check` exit 0 ("run-check: all steps passed") on stack top afb46e09 (main d4391174 + T-P2-117 + T-P2-23), load 7-15; only failures the 3 baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only); R4 on the stack top: gen-tsir-goldens 51 and gen-corpus-lean 142 rewritten byte-identical, `pnpm ts-lean verify --gate` verdict pass 675/675 PROVEN, digest byte-identical (no regeneration commit). main moved during the gate by 16497ed8 (plan-only: T-P4-18 task file + .plan/TRACKER.md); §9.1 step 6: the stack rebased onto it cleanly (tree differs from the gated top only by that commit), `node scripts/check-plan.mjs` exit 0 (656 tasks valid, warnings only).
- Merged into main by the merge train wf48-train-1 (§9.1), --ff-only, stack order T-P2-117 → T-P2-23.
