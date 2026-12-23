---
id: T-P6-89
title: "No call of a nondeterministic external is modelled as a constant: `Math.random()`, `performance.now()`"
phase: P6
lane: front
status: done
owner: wf132-impl-T-P6-89
claimed_at: 2026-12-22T23:26Z
size: M
priority: critical-path
depends_on: [T-P6-60, T-P6-85]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/external-determinism.test.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/nondeterministic-externals.test.ts"
  - "packages/front/test/fixtures/nondeterministic-externals/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/components/013-tsl-report.md"
  - "packages/front/src/registry/index.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/substitution-base.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/library-impure/input.ts"
  - "packages/front/test/fixtures/external-and-callback-mutation/input.ts"
  - "packages/cli/test/smt-differential.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/thrown-type-long-chain.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-367
---

# T-P6-89 — nondeterministic externals

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
Two calls of a function whose result JavaScript does not fix by its arguments are never equal in the model by construction. Each such call is a fresh value, or the function is refused with a located diagnostic.

## Why
An opaque external is one Lean constant applied to its arguments, so two calls with the same arguments are provably equal. Measured on `main` `a373a39c8` with a scratch project: `performance.now() - performance.now()` and `Math.random() - Math.random()` are both `extracted` with no diagnostic. By the emission rule both are provably 0 (T-P6-60's review states it for `performance.now()`), and in Node both can be non-zero. This is the case H-18 (a) decided for `new Date()` and `Date.now()`.

## Read first
- [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md) (H-18 (a)), T-P6-60 (`packages/tsir/src/clock.ts`, `packages/front/src/effects.ts` `clockRefusals`), how externals are emitted (`packages/translate/src`) and which assumption the report names for them (spec 013)

## Instructions
1. Prove the wrong equality in Lean first, for both, and record what `ts-lean verify` reports (level, reliances): if an existing assumption already covers it, say whether its text really tells a reader that `f() - f() = 0` is assumed.
2. The general case is any external: `declare function next(): number`, a method of a library object, `crypto.randomUUID()`. List the classes and decide each: known nondeterministic, unknown, known pure. For an unknown one the model must not silently choose "pure"; if refusing it would refuse most of the corpus, keep it with a located reliance that says so, and record the measured count.
3. Prefer refusing over a new modelled effect in this task; a fresh-read model for randomness can be a later task.
4. The `touches` list is a first guess (`external-reads.ts` is a new file): list the exact files in the claim commit.


## Acceptance criteria
- [x] `npx vitest run packages/front/test/nondeterministic-externals.test.ts` → exit 0: both measured functions no longer allow the equality; one row per class of instruction 2
- [x] A probe theorem `elapsed = 0` over an extracted program does not compile, or the function is refused
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A model of randomness or of a monotonic clock.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T00:49Z · wf132-impl-T-P6-89 · in-progress → blocked
- Did: the rule, its tests, spec 008/013 (CCR-EL-367) are on the branch. One file is missing: `packages/front/test/lower-panic.test.ts`, held on `main` by T-P6-85 (§6 step 3(c)). Its five entries on `panic-packages/rest` (`call-flows.ts:469`, `:471`, `module.ts:1503`, `:1642`, `:1665`) expect callers of package functions to be extracted, and this task refuses them.
- Unblocking condition: T-P6-85 `done`. Then: rebase, §6.3 amendment for that file, apply the patch below, run the file and the §7 gates, hand off.
- The patch, run in a throwaway detached worktree (removed): 351 passed (load 34); the two `kill` entries keep their power (`certain` removed at `unionParts(restType)` and at `intersectionParts(type)`: the named kills fail). It applies to T-P6-85's branch.

```diff
diff --git a/packages/front/test/lower-panic.test.ts b/packages/front/test/lower-panic.test.ts
index 667dafa6a..bf863c3fc 100644
--- a/packages/front/test/lower-panic.test.ts
+++ b/packages/front/test/lower-panic.test.ts
@@ -3,6 +3,7 @@ import { tmpdir } from "node:os"
 import { join } from "node:path"
 import { afterAll, describe, expect, it } from "vitest"
 import { extractProgram } from "../src/extract.ts"
+import { LibraryRegistry, discoverAreaEntries, type LibraryModelEntry } from "../src/registry/index.ts"
 import { extractProgram as extractKeepingEffects } from "../src/lower/module.ts"
 import { probeNativeReads } from "../src/tsapi.ts"
 import { memoInTests } from "./support/extract-cache.ts"
@@ -63,6 +64,13 @@ import { memoInTests } from "./support/extract-cache.ts"
  * (with `PANIC_SITE_ALL=1` for every read of the line) narrow a run; `PANIC_STATIC=0`
  * skips the two source scans, so a mutation is judged by fault injection alone. */
 const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
+/** The default registry, every function of `tsl-shapes` declared deterministic: extraction refuses a caller of a package
+ * function whose result nothing fixes (T-P6-89), and a refused caller would hide a lost read of the external's record. */
+class ShapesRegistry extends LibraryRegistry {
+  override get(id: LibraryModelEntry["id"]): LibraryModelEntry | undefined {
+    return super.get(id) ?? (id.startsWith("pkg:tsl-shapes/") ? { id, kind: "fn", status: "opaque", deterministic: true } : undefined)
+  }
+}
 /** The panic fixture first (it holds the refusals the property is built around); the others reach the
  * contained reads it does not. A key already swept in an earlier fixture is not swept again. */
 interface Target {
@@ -230,7 +238,7 @@ async function run(target: Target, at: number | undefined, trace = false, sticky
           },
     )
     const project = projectOf(target)
-    const options = { repoRoot: project.repoRoot, ...(target.only === undefined ? {} : { onlyModule: target.only }) }
+    const options = { repoRoot: project.repoRoot, ...(target.package === undefined ? {} : { registry: new ShapesRegistry(await discoverAreaEntries()) }), ...(target.only === undefined ? {} : { onlyModule: target.only }) }
     const result = await (target.keepEffects === true ? extractKeepingEffects(project.tsconfig, { ...options, keepEffectComputations: true }) : extractProgram(project.tsconfig, options))
     const items = new Map<string, string>()
     const externals = new Map<string, string>()
```

### 2026-12-23T04:16Z · wf132-impl-T-P6-89 · blocked → in-progress → review (T-P6-85 is done)
- Did: a declaration that calls an external whose result its operands do not fix is refused `TSL-E214` at its first such call (`packages/front/src/external-reads.ts`, run in `extract.ts` after the ownership refusals, so a hand-off keeps `TSL-E309`). `externalFixity` (`packages/tsir/src/builtins/catalogue.ts`) answers `fixed` / `varies` / `unknown`; `LibraryModelEntry.deterministic` (`packages/front/src/registry/index.ts`) is the only way to admit a package function, and no entry carries it. Spec EL-COMP-013 §3 (the class table), EL-COMP-008, CCR-EL-367.
- **Instruction 1, measured before the rule.** `randomDelta = () => Math.random() - Math.random()` and `elapsed = () => performance.now() - performance.now()`: the theorem `∀ v, f = pure v → v = .int 0 ∨ v = .nan` was proved for both, and `ts-lean verify --project … --proofs …` reported both PROVEN, `kernelChecked`, axioms `propext`, verdict pass. They rested on `a:realm.1` to `a:realm.8` and `b:model-fault`; `externals: []`, no `external-hypothesis`. None of the texts says that two calls are equal, so no existing assumption covers it. Node 26.13.0 returned 0.857… and -0.0002…. After the rule both are refused and the statement has no subject. (The plain `f = 0` is not the wrong theorem: the model fails on a fractional operand, so the theorem is about every value it returns.)
- **Instruction 2, the classes** (one row each in the front test): listed member that varies, refused; host global or unlisted `Intl`/ES member, refused; package function, refused unless its entry says `deterministic`; listed member its operands fix, extracted; ambient declaration, interface method, `Math.random` as a value, `Date()`, already refused (`TSL-E217`, `TSL-E213`).
- **The decision for an unknown external, with counts.** Extracted declarations with an `extCall`, all to listed members the operands fix: corpus 6 of 198, std-semver 4 of 27, tempo 5 of 16, zod 0, compare-versions 0 of 3, luxon 1 of 13. Calls of an unknown external: **0**. Refusing therefore costs no committed declaration, and the alternative (keep it with a located reliance) would add a register entry nothing uses.
- Acceptance:
  - `npx vitest run packages/front/test/nondeterministic-externals.test.ts` → exit 0, 16 passed
  - probe theorem: both functions are refused (above)
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 identical; `gen-corpus-lean.mjs --check` → exit 0, 158 identical; `gen-loop-examples.mjs --check` → exit 0
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, census unchanged. tempo is the same before and after: 18 extracted, 19 type-only, 111 refused, 72 re-exports. D-13 §6 core, before = after: `sameDay`, `monthEnd`, `yearDays`, `addDay`, `diffDays` `TSL-E217` (use `date`), `monthDays` `TSL-E217` (uses `monthEnd`), `date` `TSL-E217` (uses `fromISO`), `fromISO` `TSL-E246` (T-P6-90).
  - `npx vitest run packages/tsir packages/front packages/translate packages/cli` → exit 0, 501 files, 15809 passed
  - `pnpm check` → deferred to §9 step 5
- Pre-review gate: `packages/drt` and `packages/smt` also passed, in a run one commit earlier whose only failure was `thrown-type-long-chain.test.ts` (fixed since, test only). `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-89`, `check-registries`, `check-links`, `check-ccr` → exit 0. check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 83, 84, 85, 86, 88 → exit 0. `tests/vitest-projects.test.ts`, `tests/check-plan.test.ts` → exit 0.
- Tree: 673c6b48c5dda547c8b4bcf6bb708ca48f0923fd (before this entry); base 8de90bad0
- Baseline-only: yes for the suites run (no failure); the full check is the reviewer's
- Probes: 18 of 18 killed on this tree. In `nondeterministic-externals.test.ts`: `Math#random` not listed; unlisted read as fixed; the varying check dropped; any registry entry admits; constants skipped; last call reported instead of first; the two reasons swapped; the flag accepted on an adapter entry, on an ES id, with a range, or never checked. In `external-determinism.test.ts`: `Atomics.load` not listed. In `external-and-callback-mutation.test.ts`: a package id read as fixed; the pass not run; only `varies` refused; the registry flag ignored; functions skipped; the pass before the ownership refusals.
  - One survivor, argued: the `continue` after the refusal. Without it the ownership rules do not judge the smaller program again. Removing declarations only removes findings, and a removed declaration's reliances are filtered by `surviving`; two probe programs gave identical outcomes.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry; no report file
- Deviations:
  1. Tests of older tasks called `Math.random`, `console.log` or a package function as "some external". Those about the lowered program now read it with `reportOwnershipOnly` (`externals-params`, `class-member-kinds`, `effects-trust`, `throws`, `thrown-type-long-chain`). `call-flows` and `substitution-base` expect `TSL-E214` for a call the relation accepts. In three fixtures `Math.random` became `Math.sin`. T-P3-17's contracted externals are declared `deterministic` in their test registry: a contract alone no longer admits a call.
  2. `lower-panic.test.ts` reads `tsl-shapes` under a registry that declares its functions deterministic. The two `kill` entries still fail by name with their `certain` removed (run on the tree before the last rebase).
  3. The translator does not repeat the rule for a TSIR from elsewhere, unlike the clock rule: it still emits an opaque constant for `x:es/Math#random`.
  4. The rule is stated in EL-COMP-013, not EL-COMP-005, which T-P6-87 held at claim time.
  5. estimate miss: the amendments added a front `src` file and tests in two more packages (translate, cli).
- Open: T-P6-91 (filed): `viaFn = (f: () => number) => f() - f()` is still extracted, and is 0 or NaN for every Lean `f`; EL-COMP-013 §3 states the limit, no register entry does. No function of the corpus, std-semver, tempo or zod has a function-typed parameter; 4 corpus functions call a port operation. `localeCompare` and the `toLocale*` members count as fixed because a host's default locale does not change during a run.
- Next: reviewer: judge first the list of varying members (every other catalogue row is trusted as fixed) and deviation 3.

### 2026-12-23T04:41Z · wf132-rev-T-P6-89 · review → in-progress (changes requested)
The rule is right and I could not get past it. One gate failure stops the train: the new front source file is not in the mutation scope.
- [x] **F1 (blocks the train).** `packages/front/src/external-reads.ts` is in no list of `.plan/mutation-scope.json`. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → exit 1; `npx vitest run tests/mutation-scope.test.ts` → 2 failed ("covers every tracked front source file exactly once", "fails the coverage check for a front source file in neither list"). Fix: §6.3 amendment on `main` for `.plan/mutation-scope.json` and `tests/mutation-scope.test.ts` (no active task holds either); add the file to `front-core` (D-16 2(a)) and to the `FRONT_CORE` pin, both after `effects.ts`. Precedent: c5e7ec3b0 (T-P6-71). Then both commands exit 0. Step 67 reads the scope at HEAD, so commit first.
- [x] **F2 (minor, same pass).** `externalFixity("x:es/globalThis#Symbol")` answers `fixed`, but `Symbol("a") === Symbol("a")` is false in JavaScript: the row does not meet the definition of `fixed` in the function's comment and in EL-COMP-013 §3. No program reaches it today (`Symbol("a")` is refused `TSL-E213`). Add `globalThis#Symbol` to `VARYING_ROWS` and to the pinned list of `external-determinism.test.ts`. The rows that run code or read state the call does not carry (`globalThis#eval`, the `Function` constructor and `call`/`apply`/`bind`, `Reflect#apply`/`construct`, `RegExp#exec`/`test`) are also called `fixed`; probes of eval, Function, call, apply, construct, exec and test were all refused by older rules. List them too, or say in the comment that those rules refuse them first.

Verified on tree cb357688e37571ddef703c7b493fda0ec9bb4d98 (main unmoved at 8de90bad0, so no rebase and no R4 change):
- Diff: 30 paths, `check-plan --touches-diff T-P6-89` → exit 0; tracker diff empty. Deviations 1 to 5 accepted.
- Before the change, reproduced on `main`: `randomDelta`, `elapsed`, `roll`, `SEED`, `sameId`, `logs`, `today` are all `extracted`. On the branch all are refused `TSL-E214`. I did not re-prove the Lean theorem of instruction 1.
- Acceptance: `nondeterministic-externals` + `external-determinism` → exit 0, 20 passed; `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0; `tsl-census --corpus generality --check` → exit 0; `npx vitest run packages/tsir packages/front packages/translate packages/cli` → exit 0, 501 files, 15809 passed.
- Cheap gates: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr` → exit 0. Check-steps 10, 11, 12, 14, both 71, 72 to 76, 83 to 86, 88, 89 → exit 0; 67 → exit 1 (F1). Train-bounce guards and `check-plan.test.ts`: 545 passed, 2 failed (F1).
- Mutations: 18 of 20 killed. Two survivors, both equivalent: only the first refusal of a round reported (the fixpoint loop finds the rest), and the `continue` after the refusal (the implementer's argument holds). The adapted `lower-panic.test.ts` keeps its power: `certain` removed at `unionParts(restType)` fails its named kill on the faulted run.
- Probes, about 95 declarations: Symbol, regular expressions with `lastIndex`, eval, Reflect, WeakRef, iterators, default parameters, classes, nested functions, loops, Effect bodies, package values, namespaces and classes, and `//@` annotations. No nondeterministic call was extracted.
- Full gate: not run (train). Load 1.6 to 9.
- Next review: the F1 and F2 diff, their two commands, the tsir and front suites if `catalogue.ts` changes, and the guards.

### 2026-12-23T05:02Z · wf132-impl-T-P6-89 · in-progress → review (F1, F2)
- **F1.** `main` 18478ed95 amends the touches (§6.3) with `.plan/mutation-scope.json` and `tests/mutation-scope.test.ts`; no active task held either. `external-reads.ts` is in `front-core` and in the `FRONT_CORE` pin, after `effects.ts`.
- **F2.** `globalThis#Symbol` is in `VARYING_ROWS` and in the pinned list. So are the others the finding names: `globalThis#eval`, `globalThis#Function`, `Function#constructor`, `Function#prototype.{apply,bind,call}`, `Reflect#{apply,construct}`, `RegExp#prototype.{exec,test}`. The comment says why each varies and that older rules refuse the calls no form models. The class table of EL-COMP-013 §3 names examples (same CCR-EL-367). No outcome changes: goldens, corpus and census are identical.
- Commands, on the branch rebased onto 18478ed95, tree 90978a749cf34ceac30d8e595084eacdc0770a85 (before this entry), load 5 to 11:
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → exit 0
  - `npx vitest run tests/mutation-scope.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → exit 0
  - `npx vitest run packages/tsir packages/front packages/translate packages/cli` → exit 0, 501 files, 15809 passed
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-89`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `tsl-census --corpus generality --check` → exit 0
  - check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean → exit 0
  - `pnpm check` → deferred to §9 step 5
- Mutations: each of the 11 new rows removed alone → `external-determinism.test.ts` fails (11 of 11); `external-reads.ts` removed from `front-core` → `mutation-scope.test.ts` fails.
- Regenerated artifacts: unchanged. Baseline-only: yes for the suites run (no failure). Flakes: none.
- Deviations: none. Open: as in the entry of 04:16Z.
- Next: reviewer: the two commits after the last review, then the train.

### 2026-12-23T05:34Z · wf132-rev-T-P6-89 · review → review (approved (train))
F1 and F2 are fixed. Reviewed: the two commits after the last review, then the pre-merge gate on the whole branch.
- Tree gated: c31a2f1921cb3a67d0be9016cd12b7c2a45462c6, rebased onto `main` 3c7cc7b25 (T-P6-83 and T-TRK-50 merged since; clean, `git range-diff` shows every commit unchanged). Then rebased onto 0fbbb2ec7, which adds only plan files: `check-plan`, `check-plan --touches-diff T-P6-89`, step 67 and `tests/mutation-scope.test.ts` + `tests/check-plan.test.ts` re-run there → exit 0.
- Diff: inside the touches on `main`; tracker diff empty. No deviation claimed in this pass; deviations 1 to 5 were accepted in the last review.
- F2 changes no outcome: 41 probe declarations gave identical output with `catalogue.ts` before and after the commit, and regular expression literals the engine models are still extracted. I also read the list of rows still called `fixed`: none that a program can reach as an external gives two results for equal operands.
- Acceptance: `nondeterministic-externals.test.ts` → exit 0, 16 passed; `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `tsl-census --corpus generality --check` → exit 0. `pnpm check` → the train (§9.1).
- Pre-review gate: `npx vitest run packages/tsir packages/front packages/translate packages/cli` → exit 0, 502 files, 15843 passed. Check-steps 10, 11, 12, 14, 67, both 71, 72 to 76, 83 to 86, 88, 89 → exit 0.
- Cheap gates: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr` → exit 0.
- Train-bounce guards and `tests/check-plan.test.ts` → exit 0, 9 files, 547 passed.
- Mutations: 12 of 12 killed. `catalogue.ts`: `Symbol` or `RegExp` `test` dropped, `Reflect.apply` misplaced, `Math.sin` or `at` added as varying. `external-reads.ts`: constants skipped, functions skipped, `unknown` admitted, `varies` admitted, last call reported. Scope: the file dropped from `front-core`, or from the pin.
- Probes: these 41 and 25 more declarations (code-running members, regular expressions, defaults, templates, callbacks, async, switch, constants): no `Math.random` or host call was extracted.
- R4: regenerated artifacts unchanged after the rebase.
- Baseline-only: yes (no failure at all in the suites run). Flakes: none. Load 3 to 23.

train: ready

### 2026-12-23T06:13Z · wf132-train-4 · review → done (merge train)
full gate: train wf132-train-4, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0 (run-check: all steps passed; 638 test files passed, 17834 tests passed, 3 failed, all three the listed KNOWN-FAILURE rows of evaluate-decision.differential; ratchet OK, 0 unexpected).
- Stack: this task alone, gated at d00b6ed89 on `main` 0fbbb2ec7. Load 15 at the start, 8 at the end. Check-step 68 and the six Stryker-starting test files are skipped by the profile (§14, D-21).
- `main` moved to a41ddee0a during the gate, plan files only (§9 step 3). Rebased clean, `git range-diff` shows every commit unchanged. Re-run on the rebased tree → exit 0: `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `tsl-census --corpus generality --check`, `typecheck:packages`, `check-plan`, `check-plan --touches-diff T-P6-89`, `check-registries`, `check-links`, `check-ccr`, `tests/check-plan.test.ts` + `tests/mutation-scope.test.ts` (239 passed).
- R4: regenerated artifacts unchanged. Flakes: none.
