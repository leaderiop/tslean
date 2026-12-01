---
id: T-P0-70
title: "A class whose later method is refused leaves its earlier methods in the program with no outcome, its type with no outcome, and the refusal unlocated"
phase: P0
lane: front
status: done
owner: wf23-impl-T-P0-70
claimed_at: "2026-12-01T06:44:05Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/class-partial-method-refusal.test.ts"
  - "packages/front/test/fixtures/class-partial-method-refusal/**"
  - "packages/front/test/lower-module.test.ts"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-S1, TSL-M3]
adrs: []
evidence: []
ccr: null
---

# T-P0-70 — Partial class-method refusal

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** claude-impl-p256 (noted, T-P2-56 handoff), confirmed by the T-P2-56 reviewer (2026-09-30).

## Goal

When one method of a class is refused, the outcomes and the program agree: either the whole class (type and every method) is refused, located, or each method has its own outcome and every function in the program has one. No function is in the program without an outcome, and every refusal carries a located diagnostic.

## Why (measured on the T-P2-56 branch)

`lowerClass` (`packages/front/src/lower/module.ts`) pushes each lowered method into `functions` and returns early with ONLY the failing method's outcome when a later one is refused:

```ts
export class Acc {
  m1(n: number): number { return n + 1 }
  m2(n: number): number { return (n as unknown as { y: number }).y }
}
```

gives the outcomes `Acc.m2` refused `TSL-E101` and nothing for `t:…#Acc` or `Acc.m1`, while `v:…#Acc.m1` is in `program.modules[].functions`; `program.diagnostics` holds no `TSL-E101` for `m2` (the refusal is unlocated — `lowered.diagnostics` are dropped). Not a silent wrong meaning (`m1`'s body is lowered correctly, and a reader of the class type is refused), but the census counts (TSL-S1) miss `m1` and the class, the translator receives a function whose owner type has no outcome, and T-P2-56's module-state pass sees a class with no refused outcome at its span as modelled code.

## Instructions

1. Decide per the class rules (EL-COMP-005): refuse the class as a whole when a method is refused (remove the already-pushed methods and externals), or keep per-method outcomes and emit the type's outcome; either way push the method's diagnostics so the refusal is located.
2. A test pins the outcomes, the program's functions and the located diagnostic for the fixture above (and for the first, middle and last method refused).

## Acceptance criteria

- [x] every function in the program has an outcome; every refused outcome has a located diagnostic
- [x] corpus byte-identical (`node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`), or the change explained
- [x] generality census regenerated: `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88, `88-census-generality-fresh`)
- [x] `pnpm check` exits 0 (train wf23-train-2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/class-partial-method-refusal.test.ts`, `packages/front/test/fixtures/class-partial-method-refusal/**`, `packages/front/test/lower-module.test.ts`

### 2026-12-01T06:55Z · wf23-impl-T-P0-70 · in-progress → review
- Decision (Instructions 1): **per-method outcomes**, not a whole-class refusal. `lowerClass` no longer returns early when a method is refused: the refused method gets its own `refused` outcome and its returned diagnostic is pushed to `ctx.diagnostics` (so it surfaces, located, in `program.diagnostics`, exactly like `lowerFunctionDeclaration`; the program dedupes one lowering already pushed), and the loop goes on, so the methods before AND after it are lowered and the class type keeps its `extracted` outcome. An overloaded method is still refused once at its first signature (`TSL-E230`), now as one outcome, and its later signatures and implementation are skipped (`index += run.length - 1`) instead of ending the class. Justification against EL-COMP-005 / §2.1: this is the pattern the generic instances and the service accessors already follow; a caller of a refused method cannot reach the program (a method call does not resolve in v0, `TSL-E213`, and a dangling `v:` reference is closed by `closeOverRefusedDependencies`, `TSL-E217`); and a class with any refused outcome at its span is still unmodelled code for the T-P2-56 module-state pass (`module-init.ts` `unmodelledCode`: not every outcome extracted → the whole class node is scanned), so the finding's last point is closed. The early returns for member shapes (E121 heritage/fields/computed names, E122, E242, E401) are unchanged: they return before any method is pushed.
- Did: `packages/front/src/lower/module.ts` (`lowerClass` method loop); new `packages/front/test/class-partial-method-refusal.test.ts` (8 tests) + fixture `packages/front/test/fixtures/class-partial-method-refusal/{classes.ts,tsconfig.json}`: the finding's `Acc` (m2 refused E101 at its line, m1 + type extracted), first/middle/last of three refused, an overloaded middle method, a method calling its refused sibling, a clean class, and the program-wide property (every function of the program has an `extracted` outcome; every refused outcome of the fixture has a diagnostic of its code in the fixture file). Test written first: 7/8 red on the old code (commit 5500408a). `lower-module.test.ts` needed no change (in touches, untouched).
- Acceptance:
  - every function has an outcome / every refusal located → `npx vitest run packages/front/test/class-partial-method-refusal.test.ts packages/front/test/lower-module.test.ts` → exit 0, 16 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical" (no corpus change)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the diff touches no scripts/**, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config.*)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok", exit 0; `node scripts/check-plan.mjs` → exit 0 (579 tasks valid, warnings only: active touch overlaps of other tasks + this branch's stale trackers); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 98 files, 7210 tests passed (load 26.3 at start). Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`), all exit 0: 71-census-freshness (qadi.json fresh, 47/986), 71-tsir-determinism (2 files), 72-tsir-goldens (51 byte-identical), 73-assumptions (346, 0 undeclared), 74-corpus-lean (138 byte-identical), 75-lake-corpus (axioms clean). 76-lake-proofs not run: no Lean proof/library input changes.
- Implementer mutations (each run against `class-partial-method-refusal.test.ts`, source restored after each):
  - M1 refused method returns early again (`return [refused]` instead of push+continue) → killed: 6 tests (program-wide property, Acc, First, Middle, Last, Caller)
  - M2 drop `ctx.diagnostics.push(lowered)` → killed: 5 tests (program-wide property, Acc, First, Middle, Last: no located E101)
  - M3 drop `index += overloads.length - 1` → killed: "an overloaded middle method is refused once…" (two outcomes for Overloaded.b)
  - M4 overload refusal returns early again → killed: program-wide property + overloaded test (Overloaded.a/c absent)
- `git diff --stat main...HEAD`: module.ts, the new test, the fixture dir, this task file: all inside touches; no tracker edits.
- No spec/ change, no CCR (refusal codes unchanged; the outcome shape per method was already the documented one for service classes and generic instances).
- Open: none. Note for the reviewer: a call through `this` (`this.a(n)`) is refused TSL-E213 in v0 regardless of the callee, so the E217 route for a refused method's callers is not reachable from methods today; the `Caller` test pins only that the caller is not in the program.

### 2026-12-01T08:15Z · wf23-rev-T-P0-70 · review → review (approved (train))
- Verdict: **approved (train)**. Not a solo exception (priority normal, not an exit task, no §7 (a)/(b) path in the diff): no full `pnpm check` run here, no merge; the merge train (§9.1) runs the full gate. The "`pnpm check` exits 0" line stays unticked for the train.
- §9 step 1: diff = `lowerClass` method loop in `packages/front/src/lower/module.ts`, the new test, its fixture dir, this task file; all inside touches (`lower-module.test.ts` listed, unchanged: fine). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Per-method outcomes satisfy Instructions 1 (one of the two allowed options) and the Goal; no spec/ change, no CCR needed (no new code, no normative change). Deviations checked: the `Caller` note is right (reproduced: a call through `this` and a method call `a.m2(1)` from a top-level function are both TSL-E213, so the E217 route is not reachable from methods in v0; `closeOverRefusedDependencies` is presence-based, so a future resolved method call to a refused method would still be closed).
- §9 step 2 (acceptance, re-run on the branch, then on the rebased tree): `npx vitest run packages/front/test/class-partial-method-refusal.test.ts packages/front/test/lower-module.test.ts` → exit 0, 16 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → "138 corpus files byte-identical". Red-on-old reproduced: the new test against `main`'s `module.ts` → 7 of 8 failed (the clean-class test passes, as expected).
- §9 step 3 (independent mutations, against the new test file; source restored after each):
  - type outcome `refused` when any method is refused → killed (5 failed)
  - refusal located only when `index > 0` → killed (First)
  - refused method's outcome not pushed → killed (5 failed)
  - `continue` → `break` after a refused method → killed (3 failed)
  - `continue` → `break` after an overloaded method → killed (overloaded test)
  - `index += overloads.length` (skips one too many) → killed (Overloaded.c)
  - overload skip removed → killed (overloaded test)
  - test mutation: fixture `Overloaded.c` removed → killed
  - test mutation: the program-wide "every function has an extracted outcome" loop made a no-op → **survives** (the per-class tests check the same property for every fixture function; the loop guards other modules, which have no class with a refused method). Equivalent on this fixture; not a bounce.
  - throwaway probe (deleted): a class with a refused method, used from top-level functions → `t:B` extracted, `B.m1` extracted and in the program, `B.m2` refused E101 located, callers E213; no function without an outcome. Pre-existing, not this task: a class type used in a signature gets a TSL-E107 diagnostic at the class while `t:` stays `extracted` (same on `main` with a clean class).
- §9 step 4 (cheap gates, on the branch): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0; `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical.
- §9 step 5 (pre-merge gate on the tree rebased onto main 57637f4d; branch head before this entry c386b85c): R4 → nothing to do (the task lists no regenerated artifact; TSIR goldens and Lean corpus `--check` byte-identical). `npx vitest run packages/front` → exit 0, 98 files, 7210 passed. Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`), each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus (load 26.4 at start). Cheap gates re-run on the rebased tree: typecheck exit 0, hygiene ok, check-plan exit 0, goldens 51 and corpus 138 byte-identical, the two acceptance test files 16 passed.
- baseline-only: n/a (no full run by the reviewer; the train runs it).
train: ready

### 2026-12-01T09:55Z · wf23-train-1 · review → in-progress (changes requested: train wf23-train-1 red)
- Train wf23-train-1 (§9.1) boarded T-P0-70 alone (branch head c7566c3f), stacked cleanly on main d3fa4486 (stack top 7f2f6cee). R4: nothing (no regenerated artifact listed).
- full gate: train wf23-train-1, `pnpm check` → exit 1; the only failing step is `88-census-generality-fresh` ("`.reports/tsl/census/generality/census.json` is stale", "`report.md` is stale"). No `evaluate-decision.differential` failure appeared; every other step ok. Load 9.7 at start.
- Bisect (targeted, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh`): main d3fa4486 → ok; main + T-P0-70 (7f2f6cee) → FAILED. Not a flake: deterministic, caused by this diff (per-method outcomes change the generality census).
- Census drift from `node scripts/tsl-census.mjs --corpus generality` on the stack: luxon declarations 292 → 305, extracted 13 → 14, refused 278 → 290, values translated 11/13 → 11/14; summary TSL-C3 39/949 (4.11 %) → 40/962 (4.16 %); value translation 37/39 (94.87 %) → 37/40 (92.50 %); TSL-E230 42 → 51, TSL-E213 58 → 59, TSL-E100 175 → 177.
- Changes requested:
  - [ ] Add `.reports/tsl/census/generality/**` to `touches` (§8 R1 scope amendment, §6.3) with the justification in the handoff, regenerate it with `node scripts/tsl-census.mjs --corpus generality`, and add an acceptance line naming the generator and check-step 88 (R2).
  - [ ] Explain the census change, in particular the newly extracted luxon method that the translator does not emit (values translated 11/14: a third untranslated extracted value) and that TSL-C3 (H-15 hard P6 gate) denominators grow by 13 outcomes; confirm the per-method outcome count is intended for the census (D-14).
  - [ ] Add `88-census-generality-fresh` to the pre-review gate run (the extraction outcome input changes).
- train: bounced (not ready). Re-review needed for the regenerated census before the next train.

### 2026-12-01T11:05Z · wf23-impl-T-P0-70 · in-progress → review (train wf23-train-1 changes addressed)
- Rebased onto main d3fa4486 (clean, no conflicts); every result below is on the rebased tree.
- **Scope amendment (§6.3, §8 R1):** `touches` gains `.reports/tsl/census/generality/**`. Reason: the per-method outcomes change the extraction outcomes the generality census reads (luxon `Info`), so the D-14 regenerated artifact changes. It is a regenerated artifact (PROTOCOL §8 table, D-14): no ordering edge, §3.4 overlap exempt. Regenerated with `node scripts/tsl-census.mjs --corpus generality`; never hand-edited.
- **R2 acceptance line added:** `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88). Ticked: `--check` exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → "all steps passed". Determinism: generator run twice, sha1 identical (census.json 37c6677c…, report.md 642e07a4…).
- **Census drift explained** (outcomes diffed per declaration: `ts-lean extract --json` on luxon with main d3fa4486 against this branch; the other four libraries are byte-identical in the census):
  - The whole drift is ONE class, luxon `src/info.js` `export default class Info` (13 static methods). On main its first method `hasDST` is refused (TSL-E230, default parameter) and the old early return dropped everything else: no outcome for `t:src/info.js#Info` and none for the 12 later methods. That is exactly the defect this task fixes (outcomes missing, TSL-S1 undercount).
  - On the branch: `t:src/info.js#Info` extracted (+1), and the 12 later methods each get their own refused outcome (+12): `eras`, `getMinimumDaysInFirstWeek`, `getStartOfWeek`, `getWeekendWeekdays`, `meridiems`, `months`, `monthsFormat`, `weekdays`, `weekdaysFormat` TSL-E230 (default parameter values / destructured parameters: the new census group "parameter of <name> has no simple name", and "has a default value" diagnostics 10 → 15), `features`, `normalizeZone` TSL-E100, `isValidIANAZone` TSL-E213. None of the 13 methods is extracted, so the program gains no function. Code rows: TSL-E230 42 → 51, TSL-E100 175 → 177, TSL-E213 58 → 59; luxon 292 → 305 declarations, refused 278 → 290.
  - **The "newly extracted, not translated" item is the class TYPE `t:src/info.js#Info`, not a method.** The census counts every `extracted` outcome in "values extracted", and the translator output has no entry for it because the TSIR has no type `t:src/info.js#Info`: types pass 4 (`packages/front/src/types.ts`) refuses every non-adapter class (TSL-E107, its luxon row is unchanged at 25: `Info` already had the E107 diagnostic on main), while `lowerClass` reports the type `extracted`. That mismatch is pre-existing and already filed, not introduced here: main gives the same `t:` `extracted` + E107 for every class whose methods all lower (T-P2-54 Why 1 pins it: "outcome `Named` `extracted` … diagnostic TSL-E107 on `Named`"; T-P6-05 maps an admitted class type to its record; the T-P0-70 reviewer saw it too). It becomes visible in the census only now because `Info` is the first class of the corpus to reach the end of `lowerClass` (checked: no other `t:` outcome is `extracted` in any of the 5 libraries). Not fixed here: changing the class type outcome changes every clean class on main and is the scope of T-P2-54 / T-P6-05 (both list `packages/front/src/lower/module.ts`); no new filing needed.
  - **TSL-C3 / H-15:** 39/949 (4.11 %) → 40/962 (4.16 %); value translation 37/39 (94.87 %) → 37/40 (92.50 %). The denominator grows by 13 real declarations that main failed to count; the numerator's +1 is the hollow class type above, so the honest reading is 39/962 (4.05 %), a small fall, and the translation-rate fall is that same hollow `t:` (no translation refusal was added: "2 refused by the translator" unchanged). The 60 % hard threshold (H-15) is untouched; this task changes neither the threshold nor the counting definition (T-P6-33 writes it; a stricter definition never moves the threshold), and luxon is the non-scored `controls` group of D-13 once T-P6-29 lands. The per-method outcome count is intended: it is the counting every class already gets on main when all its methods lower, and what service classes and generic instances do; D-14 decides the census's regeneration class, not its counting, so it needs no change.
- **Pre-review gate** (rebased tree), one command per module, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`, each exit 0: 71-census-freshness (69.5 s), 71-tsir-determinism ("2 files passed two-process byte comparison"), 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, **88-census-generality-fresh** (added per the train). `npx vitest run packages/front` → exit 0, 100 files, 7216 passed (load 30.3 at start).
- **Acceptance re-run:** `npx vitest run packages/front/test/class-partial-method-refusal.test.ts packages/front/test/lower-module.test.ts` → 16 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical. `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: no scripts/**, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config.* in the diff).
- **Cheap gates:** `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (warnings only); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical.
- **Mutations:** no source change in this round (M1–M4 of the first entry stand). Added evidence: M1 (refused method returns early again) also makes `node scripts/tsl-census.mjs --corpus generality --check` exit 1 (both files stale, TSL-C3 back to 39/949): step 88 now guards the fix on the real corpus. Source restored (`git checkout -- packages/front/src/lower/module.ts`).
- `git diff --name-only main...HEAD` after the commit: module.ts, the test, the fixture dir, this task file, `.reports/tsl/census/generality/{census.json,report.md}`: all inside touches; no tracker edits.
- Open (for the reviewer): R4: regenerate the census last on the rebased tree before the train (D-14 §3).

### 2026-12-01T11:40Z · wf23-rev-T-P0-70 · review → review (approved (train), re-review after train wf23-train-1)
- Verdict: **approved (train)**. Not a solo exception (priority normal, not an exit task, no §7 (a)/(b) path in the diff): no full `pnpm check` here, no merge; the next train runs the full gate. The "`pnpm check` exits 0" line stays unticked for the train.
- §9 step 1: branch head 4dcbdab7 sits on main d3fa4486 (main unchanged during this review: no rebase needed). `git diff --stat main...HEAD`: module.ts, the new test, its fixture dir, this task file, `.reports/tsl/census/generality/{census.json,report.md}`: all inside touches. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Train findings: [x] census in touches (§6.3/§8 R1, D-14 regenerated artifact, no edge) with the R2 acceptance line; [x] drift explained; [x] step 88 in the pre-review gate. Deviations judged against reproduced evidence: (a) the census drift: `ts-lean extract -p fixtures/generality/luxon@4262a38/tsconfig.ts-lean.json --json` on the branch → 305 declarations, 14 extracted, 290 refused (matches the census row); `src/info.js` `Info` (13 static methods, counted in the source) gives `t:src/info.js#Info` extracted + 13 refused method outcomes (hasDST/getStartOfWeek/getMinimumDaysInFirstWeek/getWeekendWeekdays/months/monthsFormat/weekdays/weekdaysFormat/meridiems/eras E230, isValidIANAZone E213, normalizeZone/features E100), each with a located diagnostic in `src/info.js`, and a TSL-E107 diagnostic on the class at line 12. 13 = the whole declaration delta. (b) The hollow class type (`extracted` + E107, the one extra TSL-C3 numerator) is the pre-existing mismatch T-P2-54 (Why 1: "outcome `Named` `extracted` … diagnostic TSL-E107") and T-P6-05 (both `todo`) own: accepted, not this task's scope. (c) H-15: threshold and counting definition untouched; the per-method count is what main already does for a class whose methods all lower: accepted.
- §9 step 2 (acceptance, re-run): `npx vitest run packages/front/test/class-partial-method-refusal.test.ts packages/front/test/lower-module.test.ts` → exit 0, 16 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- §9 step 3 (independent mutations of `lowerClass`, source restored after each; killing test = the new test file unless noted):
  - refused method outcome with `codes: []` → killed (5 failed)
  - overload skip `index += overloads.length - 2` → killed (overloaded test)
  - overload outcome status `extracted` → killed (overloaded test)
  - type outcome dropped when any method is refused → killed (5 failed)
  - `break` after a refused last method (outcome lost) → killed (Acc, Last)
  - only the first refusal of a class is located (diagnostic push guarded) → **survives the unit tests** (no fixture class has two refused methods whose code lowering does not push itself; Caller.b's E213 is pushed by the lowering) but **killed by step 88**: `tsl-census --corpus generality --check` exit 1 (Info has 13 refusals). Not a bounce: an acceptance gate of this task kills it.
  - whole fix reverted (main's `module.ts`) → new test 7 of 8 failed, census `--check` exit 1.
- §9 step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0; `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical.
- §9 step 5 (pre-merge gate, tree = main d3fa4486 + branch): R4: `node scripts/tsl-census.mjs --corpus generality` re-run last → no change (sha1 census.json 37c6677c…, report.md 642e07a4…, byte-identical to the committed files); the task lists no TSIR golden / Lean corpus / digest. `npx vitest run packages/front` → exit 0, 100 files, 7216 passed (load 30.8). Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`), each exit 0 "all steps passed": 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh (load 26.1 at start).
- baseline-only: n/a (no full run by the reviewer; the train runs it).
- Note: the relayed user request ("make SPAWNING_TESTS shared-append and narrow T-P6-27") is not this review's step; PROTOCOL §8 already makes `SPAWNING_TESTS` shared-append. Nothing done here.
train: ready

### 2026-12-01T11:35Z · wf23-train-2 · review → done (merge train wf23-train-2)
- Train wf23-train-2 boarded T-P2-36 then T-P0-70; T-P2-36 left the train (rebase conflict with T-P6-35 on main), so this task was carried alone on main e37503fc.
- Stack: this branch cherry-picked onto e37503fc cleanly (7 commits). R4: the task lists the generality census only (no TSIR golden, Lean corpus or digest); `node scripts/tsl-census.mjs --corpus generality` re-run on the stack top → no change, no regeneration commit.
- full gate: train wf23-train-2, `pnpm check` → exit 0 "run-check: all steps passed"; vitest 3 failed | 12464 passed (12467), the 3 failures being the known `evaluate-decision.differential` KNOWN-FAILURE baseline; baseline-only: yes. Load 19.8 at start, 12.7 at end. Stack tree 0f8ce8f6 = this branch's tree after `git rebase main` (before this entry). Main did not move during the gate.
- "`pnpm check` exits 0" ticked from that run. Status: done.
