---
id: T-P6-45
title: "Destructuring parameters (`([key, child]) => …`, `({ a, b }) => …`, and a declaration's `function f([a, b]: T)`) lower through T-P6-19's pattern binding at the body head instead of TSL-E230"
phase: P6
lane: front
status: done
owner: wf91-impl-T-P6-45
claimed_at: 2026-12-16T12:03Z
size: M
priority: normal
depends_on: [T-P6-19, T-P6-31]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/default-params.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/destructuring-parameters.test.ts"
  - "packages/front/test/fixtures/destructuring-parameters/**"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/default-parameter-values.test.ts"
  - "packages/front/test/fixtures/default-parameter-values/refused.ts"
  - "packages/translate/test/destructuring-parameters.test.ts"
  - "packages/translate/test/fixtures/destructuring-parameters/**"
  - "packages/translate/test/literal-node-text.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-322
---

# T-P6-45 — destructuring parameters

> **Found by:** T-P2-28's implementer (wf73-impl-T-P2-28, 2026-12-13), PROTOCOL §6 step 5. `apps/field-path-project.ts#projectRec`
> is refused TSL-E230 at `Object.entries(value).map(([key, child]): … => …)` (line 102, column 48), so `project`, which calls it,
> is refused too (the next cause in its body), and T-P2-28 cannot state `project_empty_specs` over an emitted `project`.

## Goal

A parameter whose name is an array or object binding pattern, of a lambda (`packages/front/src/lower/expr.ts#lowerLambda`,
"a destructuring lambda parameter binds several names") or of a declaration or method (`packages/front/src/lower/module.ts`,
"parameter of <name> has no simple name"), lowers to one parameter under a synthesized id (T-P0-61's `'` ids, as T-P6-31's
`l:x'`) of the parameter's checker type, plus head bindings that read each name from it exactly as T-P6-19 lowers
`const [a, b] = $p` / `const { a, b } = $p`, in source order, before the body runs.

## Why

- T-P6-19 lowered destructuring `const`/`let` and explicitly left destructuring parameters out ("the parameter lowering binds a
  parameter id and has no statement prefix to put the temp in"). T-P6-31 has since built that prefix: a defaulted parameter is a
  synthesized parameter plus a head binding (`default-params.ts`), so the binding site now exists.
- `.map(([k, v]) => …)` over `Object.entries`/`Map#entries` pairs is idiomatic; it blocks `field-path-project#projectRec` /
  `#project` (T-P2-28) and the luxon rows T-P6-19's handoff names ("parameter of <name> has no simple name").

## Read first

- `.plan/phases/P6-generality/tasks/T-P6-19-destructuring-declarations.md` (instruction 4 and the reads it emits: tuple member,
  array element and `noUncheckedIndexedAccess`, string-literal keys, nested temps) and its code in `packages/front/src/lower/stmt.ts`.
- `.plan/phases/P6-generality/tasks/T-P6-31-default-parameter-values.md` and `packages/front/src/lower/default-params.ts`
  (the head binding and the synthesized parameter id).
- `spec/components/008-tsl-diagnostics.md` rows `TSL-E230` (CCR-EL-287, CCR-EL-307 narrowings).

## Deliverables

- the lowering of a binding-pattern parameter (lambda, declaration, method), reusing T-P6-19's pattern reads and T-P6-31's head binding;
- front and translate tests (new files above), each with a Node-vs-Lean or a refusal assertion;
- the `TSL-E230` row narrowed in spec 008 (CCR reserved at the claim), and the corpus artifacts regenerated.

## Instructions

1. A pattern parameter `p` of checker type `T` becomes the parameter `l:p'` of type `T`; the body is prefixed by the same bindings
   T-P6-19 emits for `const <pattern> = l:p'`. The call sites are unchanged (one argument per parameter).
2. Keep T-P6-19's refusals for what its declaration lowering refuses (a default inside the pattern, a rest element, a computed or
   numeric key, an array pattern over a non-array/non-tuple, an object pattern over a non-record/non-union), located at the element.
   A pattern parameter that also has a default (`([a, b] = d) => …`) composes with T-P6-31 or stays `TSL-E230`; decide and test it.
3. A lambda's parameter is an immutable binder: a write into a destructured name stays refused as a write into a lambda parameter
   (`TSL-E230`), and a write through it as T-P6-19's names are (`TSL-E313`/`TSL-E314`).
4. Regenerate TSIR goldens → Lean corpus → digest (D-11 R3: list every claims-part change), the DRT pin, and both censuses;
   `field-path-project#projectRec` will move to its next refusal (`never[]` of `Object.fromEntries([])`, TSL-E116, T-P6-46).

## Acceptance criteria

- [x] a lambda `([k, v]: readonly [string, number]) => k.length + v`, an object pattern `({ a, b }: { a: number; b: number }) => a + b`, and a declaration `function f([a, b]: readonly [number, number])` extract and agree with Node on generated inputs — `npx vitest run packages/front/test/destructuring-parameters.test.ts packages/translate/test/destructuring-parameters.test.ts` → exit 0
- [x] each kept refusal (step 2) has a negative test with its code and span
- [x] generators: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs`, the digest generator (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`) re-run; check-steps 72, 74, 77, 80, 71-census-freshness, 88 exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The parameter's checker type, not the pattern's, is the call's type (`getTypeOfParameter`, as T-P6-31): a pattern over a tuple
  type keeps the tuple read; over an array with `noUncheckedIndexedAccess` off it is `TSL-E246` (T-P6-19).
- T-P6-36: two anonymous outcome ids in one module; a synthesized parameter id must not collide either.

## Out of scope

- `for…of` heads, `catch` bindings, module-level destructuring and destructuring assignment (T-P6-19's out of scope, unchanged).
- `Object.entries` / `Object.fromEntries` over a `Record` (T-P6-46).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 · wf73-impl-T-P2-28 · created
- Filed by T-P2-28 (PROTOCOL §6 step 5): first refusal of `apps/field-path-project.ts#projectRec` on main 01b83a29c,
  `TSL-E230` at offset 5517 ("a destructuring lambda parameter binds several names — take the value, then read its fields").

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): The goal names these files: `lowerLambda` in `expr.ts`, declaration parameters in `module.ts`, T-P6-19's pattern reads in `stmt.ts`, and T-P6-31's head binding in `default-params.ts` and `context.ts`. The `front/src/lower/**` glob and the shared `lower-expr`, `lower-module` and `lower-panic` tests are dropped; a moved row is a §6.3 amendment.

### 2026-12-16T13:20Z · wf91-impl-T-P6-45 · in-progress → review
- Did: a parameter whose name is an array or object binding pattern (declaration, method, lambda, a contextually typed
  `map` callback) lowers to ONE parameter `l:pat'` of the signature's parameter type (`getTypeOfParameter`, as T-P6-31)
  and a head that binds each name exactly as T-P6-19 binds `const <pattern> = pat'` (the parameter stands for the temp;
  nested patterns get `l:pat'#k` temps). Files: `packages/front/src/lower/default-params.ts` (`lowerPatternParameter`,
  `prependHeadBindings`; `lowerDefaultParameter` synthesizes `l:pat'`/`l:pat'#2` for a pattern),
  `packages/front/src/lower/stmt.ts` (T-P6-19's `destructure` split into `refusePatternReceiver` + `bindPatternNames`;
  new export `bindPatternParameter`; `refusePatternForms`/`isBindingPattern` exported, the form messages name
  "declaration" or "parameter"), `packages/front/src/lower/module.ts` (declarations and methods),
  `packages/front/src/lower/expr.ts` (`lowerLambda`; `foreignWrite` takes the pattern names: a write INTO one is
  TSL-E230 as a lambda parameter, a write THROUGH one is left to TSL-E313/E314 as for T-P6-19's names). Spec 008 rev 1.86
  and spec/README rev 1.325, CCR-EL-322. `vitest.config.ts`: `SPAWNING_TESTS` += the translate test (membership only).
- Decision (instruction 2): a pattern parameter WITH a default composes with T-P6-31 (`T | undefined` at the call,
  `let pat'#2 := pat' ?? d` first, the names read it; a later default may read an earlier pattern's names). Tested:
  `defDecl`, `defLam` (front), `declDefault`, `lambdaDefault` (Node vs Lean).
- Kept TSL-E230 (located at the element, checked before type and default): default inside the pattern, rest element,
  computed or numeric key; also `...[a, b]` (rest parameter with a pattern, at the pattern), array pattern over a
  non-array/non-tuple, object pattern over a non-record; a write into a lambda's destructured name. A mapper refusal
  keeps its code (TSL-E102 for `[number, symbol]`, reported once).
- Acceptance:
  - `npx vitest run packages/front/test/destructuring-parameters.test.ts packages/translate/test/destructuring-parameters.test.ts` → exit 0 (25 + 4 tests; Node-vs-Lean `#guard`s over 9 entry points, 36 rows; wrong-value control rejected)
  - each kept refusal: `REFUSED` table in the front test (code, line, column, detail), 13 rows, both `noUncheckedIndexedAccess` settings
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0 (manifest: `field-path-project#projectRec` TSL-E230 → TSL-E116, as instruction 4 predicts, T-P6-46); `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → exit 0 (only `FieldPathProject.sourcemap.json` code); `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, TSL-C3 244/320 (76.25 %)
  - check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, on the final rebased tree e81db69e over main 24bae587e): 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 77-regeneration, 80-drt-pr, 71-census-freshness (qadi replay fresh), 88-census-generality-fresh → each exit 0
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (315 registered, 315 cited)
  - `pnpm check` exits 0: deferred to §9 step 5 (implementer does not run it, §7)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-45` exit 0 (all paths inside touches on main); `node scripts/check-lean-axioms.mjs TsLeanCorpus` clean.
- Pre-review gate: `npx vitest run packages/front` exit 0 (162 files, 8772 tests); `npx vitest run packages/translate` exit 0 (190 files, 3254 tests); `npx vitest run packages/cli` exit 0 (36 files, 889 tests) — on the tree before the last rebase (main then d29094934); after rebasing onto 24bae587e (T-P6-48/T-P6-49: drt, oracle.ts, tests; none of this task's inputs) re-ran the 7 affected files (`tests/vitest-projects.test.ts`, both destructuring-parameters, both destructuring-declarations, default-parameter-values, translate literal-node-text: 86 tests) and the check-steps above, all exit 0. `packages/front/test/lower-panic.test.ts` alone: exit 0, 342 tests (the new SWEEP pairs `literal-node-text: callSignatures, parameterType` swept with no violation).
- Tree: e81db69ed3a6c15116bb6511a1a74b73df8f46a7; base main 24bae587e.
- Baseline-only: n/a (full check deferred to the reviewer).
- Probes (implementer mutations, each applied alone, killing test in `packages/front/test/destructuring-parameters.test.ts` unless named):
  - M1 lambda pattern branch disabled → "a lambda's pattern parameter, annotated or contextually typed …"
  - M2 pattern-name set built from temps instead of names → "a lambda's destructured name is its parameter …"
  - M3 write INTO a pattern name not refused → same test
  - M4 write THROUGH a pattern name falls to the capture check (E302) → same test
  - M5 every write counted as INTO → same test
  - M6 declaration pattern branch → old "no simple name" refusal → "a declaration's tuple pattern …", default-parameter-values "what stays refused …"
  - M7 pattern forms check removed → `restElem`/`objRest`/`elemDefault` REFUSED rows
  - M8 `...[a, b]` refusal removed → `restParam`, `lamRestParam` rows
  - M9 default branch of a pattern disabled → "a pattern with a default composes with T-P6-31 …"
  - M11 `lowerDefaultParameter` pattern ids not synthesized → same test
  - M12 receiver check removed from `bindPatternParameter` → `strPat`, `setPat`, `lamStrPat` rows
  - M13 form messages say "declaration" for a parameter → `elemDefault`, `lamElemDefault`, `formBeforeDefault` rows
  - M14 head names never made mutable → "a declaration's name the body assigns is mutable …", default-parameter-values "a reassigned defaulted parameter is a mutable binding"
  - M15 lambda position not advanced after a pattern → "each parameter after a lambda's pattern reads the signature at its own position"
  - survivors (equivalent, justified): M10 `if ("code" in type) return type` after `mapType` in `lowerPatternParameter` removed — `bindPatternParameter`'s `refusePatternReceiver` reports a Diagnostic-valued type as itself, so the outcome and the diagnostics are identical (the test asserts one TSL-E102 at the line); the `!isBindingPattern` guard in `module.ts` (a parameter name is an Identifier or a binding pattern, so it is unreachable) and `signatureParameterType`'s `undefined` arm (an overloaded declaration is refused TSL-E230 before parameters are lowered, a lambda or method has one signature; the same guard as T-P6-31's) — kept as defensive refusals.
- Regenerated artifacts: changed: `fixtures/golden/tsir/manifest.json`, `lean/TsLeanCorpus/Apps/FieldPathProject.sourcemap.json`, `packages/cli/test/golden/corpus.report.digest.json` (report sha only), `.reports/tsl/verify/report.json`, `.reports/tsl/census/qadi.json` (`CustomPredicate.ts#customServing` TSL-E230 → TSL-E108, `Predicate.ts#formulaFor` TSL-E230 → TSL-E401); unchanged: `.reports/tsl/drt/pr.json` (regenerated, byte-identical), `.reports/tsl/census/generality/**` (luxon, the library with the "no simple name" rows, is refused as a project, TSL-E007). Digest claims part (`jq '{verdict, steps, summary, register, theorems}'`) on main vs branch: identical.
- hub packages/front/src/lower/expr.ts: clean (no other active holder; T-P2-143 merged before the claim, b28c3bc54).
- Flakes: none.
- Deviations: (1) the claim commit records `hub … shared 1/2`, not the prompt's `2/2`: T-P2-143 was already `done` at the claim. (2) touches amended on main twice (§6.3): +`.reports/tsl/verify/report.json` (57db41210; the digest generator writes it), +`packages/front/test/lower-panic.test.ts`, `packages/front/test/default-parameter-values.test.ts`, `packages/front/test/fixtures/default-parameter-values/refused.ts`, `packages/translate/test/literal-node-text.test.ts` (d29094934; they asserted destructuring parameters stay TSL-E230, and the panic SWEEP must list the new signature reads). No src file added (no estimate miss). (3) Rebase onto 24bae587e: `spec/README.md` Change History conflict with T-P6-49's 1.324 (append-only, §8): both kept, this entry renumbered 1.325.
- Open: none. Next: `field-path-project#projectRec` now stops at TSL-E116 (`never[]` of `Object.fromEntries([])`), T-P6-46.

### 2026-12-16T13:23Z · wf91-rev-T-P6-45 · review → in-progress (changes requested)
- Did: reviewed the branch at a43110fab (based on main 24bae587e, so no rebase was needed) per §9 steps 1 to 4. The diff matches the Deliverables, Out of scope and Pitfalls. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty. The `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only (§7 (b) does not apply). Deviations (1) to (4) are accepted: the touches amendments 57db41210 and d29094934 are on main, and the spec/README 1.325 renumbering is append-only.
- Acceptance (re-run): `npx vitest run packages/front/test/destructuring-parameters.test.ts packages/translate/test/destructuring-parameters.test.ts` exit 0 (2 files, 29 tests). `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0. The generators, check-steps and full gate were not re-run because the outcome is a change request (§9 step 5 runs only on approval).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-45` exit 0 (21 paths, all inside touches).
- Probes (reviewer mutations, each applied alone against the front destructuring-parameters, default-parameter-values and destructuring-declarations tests, plus the translate destructuring-parameters test where named):
  - R3: the defaulted pattern's names read `pat'` instead of the `pat' ?? d` binding. KILLED by front "a pattern with a default composes with T-P6-31" and translate "every row agrees with Node".
  - R9: the object-pattern receiver check is disabled. KILLED by `arrObj` and `arrayObjD`.
  - R5: `paramIds.push(destructured.param.id)` is removed in `module.ts`. SURVIVED. Judged equivalent: `pat'` cannot be named in the source, so no `assign` is rooted at it, and writes through the names are refused TSL-E313/E314 first.
  - R1: the `declared === undefined` arm of `lowerPatternParameter` is removed. SURVIVED, and it is **not** equivalent (finding 1).
- Throwaway probes at the public interface (`extractProgram` on a scratch project):
  - These extract: nested lambdas with patterns, a declaration pattern plus a T-P6-19 `const` pattern plus a lambda pattern in one function, an exported arrow `const` with a pattern, a local named `pat` beside `l:pat'`, and `[a]: T | undefined = d`.
  - These are refused: a write into an outer lambda's pattern name from an inner closure (TSL-E302), and union-typed patterns (TSL-E103, the mapper's code).
- Findings (changes requested):
  - [ ] 1. The handoff says the `signatureParameterType` undefined arm (`lowerPatternParameter`, "belongs to a function with no single signature") is unreachable: "an overloaded declaration is refused TSL-E230 before parameters are lowered, a lambda or method has one signature". That is false, because a **constructor** reaches it. `export class K { readonly s: number; constructor([a, b]: readonly [number, number]) { this.s = a + b } }` makes `v:index.ts#K.constructor` refused TSL-E230 at the pattern (line 1, column 50) with that message, since the constructor node's type has no call signature.
    - With the arm removed (R1), the same source turns into `t:index.ts#K` refused **TSL-E241**, with K's constructor no longer reported on its own. No test fails: the front destructuring-parameters, default-parameter-values and destructuring-declarations files all pass (67 tests).
    - §7 accepts a survivor only with a test or a justification that holds on every reachable input. Fix: add a refusal row for a constructor's pattern parameter (code TSL-E230, the pattern's line and column, the detail) to `packages/front/test/destructuring-parameters.test.ts`, and show that R1 is killed. Alternatively, lower constructor pattern parameters (that would also need T-P6-31's matching constructor default refusal, "parameter `a` has a default value, but its function has no single signature", which is outside this task), with a test either way.
  - [ ] 2. In `spec/components/008-tsl-diagnostics.md` (CCR-EL-322), the narrowed `TSL-E230` row and the revision 1.86 Change History list what stays refused but omit a constructor's destructuring parameter (and, generally, a function with no single call signature), which is still TSL-E230. Add it to the row's still-refused list and to the 1.86 entry, keeping the revision (the branch is unmerged), then re-run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
  - [ ] 3. Correct the survivor justification in a new handoff entry (do not edit the earlier one): name the constructor case and the test that now kills R1.
- Tree: 97af0508d871158fa35a7cf4e26ebc06ab6fe862 (reviewed head a43110fab; base main 24bae587e).
- Baseline-only: n/a (no full gate: changes requested).
- Regenerated artifacts: not re-checked (R4 runs only on approval). A fix limited to tests and spec text changes no regenerated artifact. If the code changes, re-run the generators per instruction 4.
- Flakes: none.
- Next: fix findings 1 to 3, then return to review. The next review repeats steps 1 to 4 for the new diff, runs R1 again, and runs the pre-merge gate (train).

### 2026-12-16T13:40Z · wf91-impl-T-P6-45 · in-progress → review
- Did: fixed the three findings of wf91-rev-T-P6-45. No source change; a test and the spec text only.
  - [x] 1. Added the test "a constructor's pattern parameter stays refused TSL-E230 at the pattern: a constructor has no call signature to read its type from" to `packages/front/test/destructuring-parameters.test.ts`. The fixture line is `export class PatCtor { readonly s: number; constructor([a, b]: readonly [number, number]) { this.s = a + b } }`. For both `noUncheckedIndexedAccess` settings, it asserts `v:index.ts#PatCtor.constructor` refused `["TSL-E230"]`, the diagnostic at the pattern's line and column (`[a, b]`), and the detail "the destructuring parameter `[a, b]` belongs to a function with no single signature". I chose to keep the refusal rather than lower constructor patterns (that would need T-P6-31's matching constructor-default refusal changed, outside this task).
  - [x] 2. `spec/components/008-tsl-diagnostics.md`: the `TSL-E230` row's still-refused list and the 1.86 Change History entry (revision kept, CCR-EL-322) now name a destructuring parameter of a function with no single call signature (a constructor's), at the pattern. The `spec/README.md` 1.325 CCR-EL-322 entry says the same (revision kept).
  - [x] 3. Corrected survivor justification (replaces the claim in the 13:20Z entry, which is left as written): the `signatureParameterType` `undefined` arm of `lowerPatternParameter` is **reachable**. A constructor's node type has no call signature, so a constructor's pattern parameter reaches it. It is not a defensive refusal: it is the refusal for that case. Mutation R1 (the arm removed, line 145 of `default-params.ts` deleted) is now **killed** by the new constructor test (1 failed, 25 passed in `destructuring-parameters.test.ts`); the source was restored, `git diff` clean on it. The other two survivors stand as justified: M10 (equivalent, the mapper's Diagnostic is reported as itself) and the `!isBindingPattern` guard in `module.ts` (a parameter name is an Identifier or a binding pattern). The reviewer's R5 survivor was judged equivalent by the reviewer.
- Acceptance:
  - `npx vitest run packages/front/test/destructuring-parameters.test.ts packages/translate/test/destructuring-parameters.test.ts` → included in the run below, exit 0
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 261 active links OK; 315 registered, 315 cited)
  - `pnpm check` exits 0: deferred to §9 step 5 (implementer does not run it, §7)
- Affected tests: `npx vitest run packages/front/test/destructuring-parameters.test.ts packages/front/test/default-parameter-values.test.ts packages/front/test/destructuring-declarations.test.ts packages/translate/test/destructuring-parameters.test.ts` → exit 0, 4 files, 72 tests.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 162 files, 8777 tests (load 1-min 19.8 to 23.6). No translate source or test changed in this round, and no check-step input changed (no src, refusal outcome or generator input changed; the new fixture line is in a test's temp project), so the check-steps and generators of the 13:20Z entry stand.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-45` exit 0 (21 paths, all inside touches on main).
- Regenerated artifacts: none changed in this round (no src change).
- Tree: base main 24bae587e (no rebase needed).
- Baseline-only: n/a (full check deferred to the reviewer).
- Flakes: none.
- Deviations: none.
- Open: none.

### 2026-12-16T15:35Z · wf91-rev-T-P6-45 · review → review (approved (train))
- Did: re-reviewed the fix round 760aa7fc1 (§9 steps 1 to 4 for the new diff, then the step 5 pre-merge gate). The new diff is one fixture line and one test in `packages/front/test/destructuring-parameters.test.ts`, and the spec 008 `TSL-E230` row, its 1.86 entry and the spec/README 1.325 entry; no source change. Findings 1 to 3 of the 13:23Z entry are fixed. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty. Deviation "check-steps and generators not re-run this round" is accepted: the reviewer re-ran all of them below.
- Rebased onto main twice while the gate ran: 24bae587e → e4abdca0d (T-P6-64 changes `packages/translate/src/expr.ts`, a package this diff touches; the R4 generators, check-steps and the translate and cli suites were re-run on that tree, below) → 37bf095dd (a plan-only touches amendment of T-P6-62; nothing to re-run). No conflicts.
- Acceptance (re-run): `npx vitest run packages/front/test/destructuring-parameters.test.ts packages/translate/test/destructuring-parameters.test.ts` exit 0 (2 files, 30 tests); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (315 registered, 315 cited); generators and check-steps per R4 below; each kept refusal: the `REFUSED` table plus the new constructor test.
- Probes (reviewer mutations, each applied alone, source restored after each, `git diff` clean):
  - R1 again: the `declared === undefined` refusal of `lowerPatternParameter` deleted → KILLED by "a constructor's pattern parameter stays refused TSL-E230 at the pattern …" (1 failed, 25 passed).
  - R1b: its detail cut to "belongs to a function" → KILLED by the same test (the detail assertion is live).
  - Throwaway probe at `extractProgram`: `constructor([a, b]: … = [1, 2])` refused TSL-E230 at 1:50 by T-P6-31's "has a default value, but its function has no single signature" (consistent with the spec row); `constructor({ x }: …)` refused TSL-E230 at the pattern with the new detail, a caller `new B({ x })` TSL-E217; an exported arrow `const` with a tuple pattern extracts.
- Pre-merge gate (§9 step 5, on the rebased tree over e4abdca0d; the later main commit is plan-only):
  - R4: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` each exit 0, verdict pass, TSL-C3 244/320 (76.25 %); the tree stayed clean (no regeneration commit needed); digest claims part (`jq '{verdict, steps, summary, register, theorems}'`) identical to main.
  - check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time): 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 77-regeneration, 80-drt-pr, 71-census-freshness, 88-census-generality-fresh → each exit 0.
  - `npx vitest run packages/translate` exit 0 (192 files, 3260 tests); `npx vitest run packages/cli` exit 0 (36 files, 890 tests); `npx vitest run packages/front` exit 0 (162 files, 8777 tests, on the tree over 24bae587e: the later main commits change no front file); front destructuring-parameters, default-parameter-values, destructuring-declarations, lower-panic and `tests/vitest-projects.test.ts` re-run on the rebased tree: exit 0 (5 files, 417 tests).
- Cheap gates (rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-45` exit 0 (21 paths, all inside touches on main); `node scripts/check-lean-axioms.mjs TsLeanCorpus` clean.
- hub packages/front/src/lower/expr.ts: clean (no other active holder on main 37bf095dd).
- Nit (not blocking): the `it("a parameter type the mapper refuses …"` line after the new test lost its two-space indentation.
- Baseline-only: n/a (train: the full gate is the train's, §9.1).
- Flakes: none. Load 1-min 10.7 to 33.7 during the gate.
- Tree: rebased branch over main 37bf095dd.
- verdict: approved (train)
train: ready

### 2026-12-16T15:21Z · wf91-train-2 · review → in-progress (changes requested)
- Did: carried the branch on merge train wf91-train-2 (§9.1; stack = main 37bf095dd + this branch at 9f7b79ce1, no rebase needed). R4 on the stack top (TSIR goldens → Lean corpus → digest) left the tree clean (verdict pass, TSL-C3 244/320, 76.25 %).
- Full gate: train wf91-train-2, `pnpm check` exit 1 on the stack top. Failures: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) and 1 unexpected failure:
  `packages/tsir/test/spread-calls.test.ts > no input-sized array is spread into a call in a package source (T-CHK-16, C09.14) > every call that still spreads an array is listed as bounded, and every listed call still exists`
  `expected [ "packages/front/src/lower/module.ts:1326: head.push(...destructured.head)" ] to deeply equal []`
- Bisect: the test re-run alone fails on the stack top (1 failed, 8 passed) and passes on main 37bf095dd alone (9 passed); deterministic, not a load flake (load 1-min 41.4).
- Changes requested:
  - [ ] 1. `packages/front/src/lower/module.ts:1326` spreads an array into a call (`head.push(...destructured.head)`), which T-CHK-16's guard forbids unless listed as bounded. Replace the spread (for example a `for … of` push, or `head = head.concat(…)` if the binding allows it), or, if the spread is bounded, list it in `BOUNDED` of `packages/tsir/test/spread-calls.test.ts` (outside this task's touches: a §6.3 scope amendment). Check the other new code of this diff for the same pattern.
  - [ ] 2. Re-run `npx vitest run packages/tsir/test/spread-calls.test.ts` and the front suite, then return to review.

### 2026-12-16T16:40Z · wf91-impl-T-P6-45 · in-progress → review
- Did: fixed the train wf91-train-2 findings. Finding 1: `packages/front/src/lower/module.ts:1326` `head.push(...destructured.head)` → `pushAll(head, destructured.head)` (`pushAll` from `@ts-lean/tsir`, already imported in the file; same order, same result, no stack-sized spread). No `BOUNDED` entry, so no touches amendment. Scanned every added line of `git diff main...HEAD -- 'packages/*/src'` for `(...`: that line was the only spread call. Finding 2: tests re-run below.
- Mutation: restore `head.push(...destructured.head)` → KILLED by `packages/tsir/test/spread-calls.test.ts > … every call that still spreads an array is listed as bounded, and every listed call still exists` (1 failed, 8 passed); source restored.
- Affected tests: `npx vitest run packages/tsir/test/spread-calls.test.ts` → exit 0 (9 passed).
- Pre-review gate: `npx vitest run packages/front packages/tsir/test/spread-calls.test.ts` → exit 0, 163 files, 8786 tests (load 1-min ~46 at start, ~19 at end). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 72-tsir-goldens` → exit 0 (the change does not alter lowering output). translate and cli suites not re-run: the change is semantics-preserving in front only, and the reviewer's 15:35Z entry covers them on this base.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-45` exit 0 (21 paths, all inside touches on main).
- `pnpm check` exits 0: deferred to §9 step 5 (train).
- Regenerated artifacts: none changed.
- Tree: base main 37bf095dd (no rebase needed).
- Baseline-only: n/a.
- Flakes: none.
- Deviations: none.
- Open: none.

### 2026-12-16T17:15Z · wf91-rev-T-P6-45 · review → review (approved (train))
- Did: re-reviewed the fix round 42fe626ed for the train wf91-train-2 finding (§9 steps 1 to 4 for the new diff, then the step 5 pre-merge gate). The new diff is one line, `packages/front/src/lower/module.ts:1326` `head.push(...destructured.head)` → `pushAll(head, destructured.head)` (`@ts-lean/tsir` `bulk.ts`: a `for … of` push, same order and result). Train findings 1 and 2 are fixed. Reviewer scan of every added line of `git diff main...HEAD -- 'packages/*/src'` for `...`: no spread left. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty. The implementer's deviation (translate and cli suites not re-run) is moot: the reviewer re-ran both below.
- Acceptance (re-run): `npx vitest run packages/tsir/test/spread-calls.test.ts packages/front/test/destructuring-parameters.test.ts packages/front/test/default-parameter-values.test.ts` exit 0 (3 files, 50 tests); `npx vitest run packages/front/test/destructuring-parameters.test.ts packages/translate/test/destructuring-parameters.test.ts` exit 0 (2 files, 30 tests); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (315 registered, 315 cited).
- Probes (reviewer mutations on line 1326, each applied alone, source restored, `git diff` clean):
  - M-A head bindings pushed in reverse order → KILLED by the front and translate `destructuring-parameters` tests (e.g. "every row agrees with Node").
  - M-B head bindings dropped → KILLED by "a declaration's tuple pattern is one parameter `l:pat'` …" and 25 more front tests.
  - M-C only the first head binding pushed → KILLED by the translate "every declaration of the fixture is extracted and emitted" and "every row agrees with Node".
- Pre-merge gate (§9 step 5):
  - R4 (on 37bf095dd + branch): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` each exit 0, verdict pass, TSL-C3 244/320 (76.25 %); tree stayed clean, no regeneration commit, digest claims part unchanged.
  - `npx vitest run packages/front packages/tsir/test/spread-calls.test.ts` exit 0 (163 files, 8786 tests); `npx vitest run packages/translate packages/cli` exit 0 (228 files, 4150 tests).
  - check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time): 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 71-census-freshness, 88-census-generality-fresh → each exit 0.
  - main moved during the gate to b3ae67868 (plan-only: P4 task files and both trackers); rebased onto it with no conflict; nothing the new commit changes is an input of the gate above. `node scripts/check-plan.mjs` exit 0 and `--touches-diff T-P6-45` exit 0 (21 paths) on the rebased tree.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-45` exit 0.
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P6-62-record-class-literal-extra-members HEAD` exit 0, no conflict).
- Baseline-only: n/a (train: the full gate is the train's, §9.1).
- Flakes: none. Load 1-min 20.9 to 55.9 during the gate.
- Tree: rebased branch over main b3ae67868.
- verdict: approved (train)
train: ready

### 2026-12-16T18:05Z · wf91-train-3 · review → done
- Did: carried the branch alone on merge train wf91-train-3 (§9.1; board in `.git/tsl-train`, stack = main b3ae67868 + this branch at 76dc17f92, already based on main, no rebase or conflict). R4 on the stack top (TSIR goldens → Lean corpus → digest) each exit 0, verdict pass, TSL-C3 244/320 (76.25 %); the tree stayed clean, no regeneration commit.
- full gate: train wf91-train-3, `pnpm check` exit 1 on the stack top 76dc17f92 with only baseline failures and one load flake: 97 steps, 96 ok; vitest 17036 tests, 4 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) + `tests/mutation-gate.test.ts > … (c) … > exit-scope: a whole-front attestation, …` timed out at 30000 ms (load 1-min ~50-60). §11 rule 10: re-run alone (`npx vitest run tests/mutation-gate.test.ts -t "exit-scope"`) exit 0, 1 passed in 1.4 s, load 1-min 22.2; the test is outside this diff (scripts mutation policy). Counted green: baseline-only: yes (plus the recorded load flake).
- Acceptance: "`pnpm check` exits 0" ticked from this run.
- main did not move during the gate (b3ae67868 at start and end).
- Flakes: `tests/mutation-gate.test.ts` exit-scope timeout, load 1-min 54-63 during the gate, 22.2 at the re-run.
