---
id: T-P6-429
title: '`verify` marks each function as one that the model may stop, gives no reason, and prints nothing: `x / 2` at 0.5 has no answer in Lean and nobody is told'
phase: P6
lane: evidence
status: done
owner: obj-O9
claimed_at: 2026-12-27T23:30Z
size: L
priority: critical-path
depends_on: [T-P6-411]
human_gate: null
touches:
  - ".reports/tsl/verify/report.json"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/model-stops.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "packages/cli/test/fixtures/lean/audit-source-token.scenario.json"
  - "packages/cli/test/fixtures/lean/external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-broken-proof.scenario.json"
  - "packages/cli/test/fixtures/lean/project-external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/project-introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/project-sorry.scenario.json"
  - "packages/cli/test/fixtures/lean/skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/sorry-proof.scenario.json"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/model-stops-join.test.ts"
  - "packages/cli/test/model-stops.test.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/support/claims-world.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/operations.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/mutation-emit-translation.test.ts"
  - "packages/translate/test/operations.test.ts"
  - "scripts/check-report-claims.mjs"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-008]
evidence: []
ccr: CCR-EL-477
---

# T-P6-429 — Where the model stops, and why

> **Filed 2026-12-27T21:03Z under PROTOCOL §16** by obj-O9: a slice of O9, ordered by the coordinator; found by obj-O1 (`verify --project` of one file).

## Goal
The report says of each function where the model may stop and why, and says of no function that it may stop when it cannot.

## Why
`half = (x: number): number => x / 2` has no answer in Lean at 0.5. Its row has `modelFault: "possible"` and no reason. So has `(b: boolean) => b ? "a" : "b"`, which cannot stop. The printed line says nothing, `b:model-fault` exists only beside a theorem, and `a:trust-1` says "numeric inputs range over all JS numbers", which is false: the model has one value for all fractions.

## The rule
1. **Cannot stop.** The model stops only where a value `JsFault.model` is built. A function cannot stop when no definition it reaches builds one, it has no opaque constant, and it calls no function it was given. That a type names `JsFault`, or that a `match` takes a fault apart, builds none; today both count, so every function is marked. This is judged on the Lean definitions after the build.
2. **May stop.** Otherwise the row lists the places: the operation, its line in the TypeScript source, and the reasons that its definition can give: a fraction (`nonIntegral`), the sign of a zero (`signOfZero`), a number beyond 2^53 (`unsafeNumber`), no model for it (`unsupported`).
3. **Cannot tell.** A listed place is one that the definition allows, not one that an input was found for (`xs.length + 1` is listed). The text says "may stop", never "stops". A function given as an argument and an opaque constant are named as such. A module that was not built is `not-determined`, never "cannot stop".
4. The printed line of the function shows it, with or without a theorem. `b:model-fault` is in the register when a function may stop.
5. `a:trust-1` says what is true of numbers: whole numbers to 2^53, NaN and the infinities are exact; -0 is held as 0; every fraction is one value, and the model stops where the answer depends on which.

## Instructions
1. The rule goes into EL-COMP-013 and the rows are written red, before `verify.ts` or `claims.ts` changes.
2. Rows: a division, a sum, a comparison, a remainder by zero, `Math.floor`, a text of a number, a built-in without a model, a callback, a call of another function that may stop, a loop; and ones that cannot stop: a choice of two texts, a read of a field, `typeof`, a throw of its own.
3. Every "cannot stop" of the corpus is checked against the DRT report: a function with a case outside the model may not have it.
4. The claims document binds the new fields as it binds `modelFault`: an edited one is found.

## Acceptance criteria
- [x] `packages/cli/test/model-stops.test.ts` → exit 0, red before the change
- [x] No function of the corpus that has a case outside the model is said to be unable to stop
- [x] Hand-applied mutants of each branch are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)
## Out of scope
- Arithmetic of fractions: T-P11-04, T-P11-05.
## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T23:10Z · obj-O9 · note
- T-P6-441 (`tsl/O1-constant-given-out`) changes the same printing in `verify.ts`: each declaration has one row for each of its theorems, with status and assumptions. Build on it: the mark of a function that can stop goes in the row of the declaration, a fact about a theorem in the row it has.

### 2026-12-28T00:58Z · obj-O9 · claimed, ready for review
- Did: EL-COMP-013 §2.2 is the rule. Lean judges the built definition (`introspect.ts`): the reasons are the constructors of `ModelError` in the values it reaches, a definition being of a library by its module. The translator records which names the text of each expression adds (`operations.ts`, `DeclarationOutcome.operations`); `model-stops.ts` joins the two into `stops` of a row. The printed line, the register, `validateReport`, the claims document and `check-report-claims` use it. Branch `tsl/T-P6-429`, 9 commits, head b0ac7ffd0.
- Acceptance: `vitest run` of the 41 files that the change reaches, nice 19, 2 workers → 1,069 passed, 1 failed (`id-grammar-guard`: an id cut by hand in `operations.ts`); repaired in b0ac7ffd0, and that file with the 4 files of the change and of the list of projects → 92 passed. The 41 files were not run again as a whole. `tsc -p packages/tsconfig.json`, `check-front-hygiene`, `check-lean-seam`, `check-translate-imports` → exit 0. No whole suite of a package: stopped on the coordinator's order; the gate runs them.
- Tree: 779d9a9d6329fbd004794fe93f31b03cc5079021; base a6dd9e483.
- Baseline-only: no
- Corpus: 112 functions may stop and 79 cannot; none of the 79 has a case outside the model in `pr.json`, and each reason the DRT met is listed. 285 places, 10 without a line (the end of a body). The generated Lean is the same byte for byte.
- Probes: 38 mutants. 33 killed at once. Three survivors got a row (a read of a given parameter; an edited report; the text "not determined"). Two showed filters in the Lean program that changed no answer: removed, the answers for all 399 declarations are the same.
- Regenerated artifacts: the corpus report and its digest (only size and sha256 differ, no claim), and the recorded Lean scenarios (the text of the program is their key).
- Flakes: none
- Deviations: 1. `packages/front/src/trust.ts` is unchanged. The TSIR note says what a caller may give, which is true; `verify` adds to the register entry which numbers the model holds. A change of the note would change the hash of 14 goldens and make the DRT evidence stale. 2. `stops` has two reasons more than the rule: `outside` (a built-in without a model) and `given` (a function it is given).
- Open: `unsupported` is one word for two things, a value that is not of its TypeScript type (a narrowing) and one that an operation has no model for; the text says "a value that the model does not take".
- Next: a scan by name misses private definitions: `Math.floor` stops in one. `closure`, which finds `deps` and `opaques`, still goes by name.

### 2026-12-28T02:35Z · obj-O9 · rework after the review of b0ac7ffd0, ready for a second reading
- Did: one rule replaces the list of forms. Lean reads the whole type of a declaration: the parameters, and what the result takes later (a returned function, a record, a list, a type definition, the services of an `Effect`). A function of the program that is supplied there may stop, and each call of one is a place (`db.findUser`, `g`). A type that cannot be followed gives `not-determined`.
- `stops` is `null` where a function was not judged, and `validateReport` and `check-report-claims` refuse anything else there. `unsupported` reads "a case that the model does not cover". `Date.parse` no longer speaks of a given function, and a destructured parameter is `parameter 2`.
- Branch: `tsl/T-P6-429-on-454`, head a8a5a9bdc, tree 1d75a67b5dcc5efa8d9d76d5fc329d4da1bcab5c, on 61108dd0c of T-P6-454. Rebased on main when T-P6-454 is in. The old branch `tsl/T-P6-429` is kept.
- Rows: 11 of the first 14 new rows were red before the repair: the seven forms, an optional `g`, `Date.parse`, two destructured parameters.
- Acceptance: 29 test files, every one that imports the changed code, builds a report or reads the corpus report → 923 passed. `tsc`, `check-ccr`, `check-lean-seam`, `check-front-hygiene`, `check-translate-imports` → exit 0. No whole suite: the gate runs them.
- Corpus (this replaces 112 and 79): 117 functions may stop and 74 cannot; 292 places, 10 without a line. New against b0ac7ffd0: `activate`, `lookupName`, `signatureCount`, `Directory.findUser`, `SignatureHistory.signaturesFor`; `checkout` was marked already and lists `gw.charge` now.
- Theorems with the boundary `model-fault`: 732 at a6dd9e483, 529 now, none new. Each declaration that the 203 are about is judged unable to stop. The theorems about `activate`, `lookupName` and `signatureCount` have theirs.
- What "cannot stop" rests on: the DRT runs 49 of the 74, and none had a case outside the model. It does not run the other 25 (not exported, or a type without a codec), so there the claim rests on the Lean definition alone.
- Probes: 21 mutants. 19 were killed. `stop-only-fault` showed a condition without effect (`JsResult` unfolds to `JsFault`), which is removed. `count-instances` got a row and is killed.
- Not covered by a row from a real build: a type that cannot be followed. No TypeScript that is accepted today gives one; the join has a test of its own for it.
- Flakes: none

### 2026-12-28T03:55Z · obj-O9 · on the final head of T-P6-454, approved by a868d9042a7000864
- Head 3f08bacadb2b54e0fff2f3df7e827c27fa9cbff3, tree c477722a84cd53575be3f604eb68b2cefc1cd468, on d15f32d93. The sources of T-P6-429 are the lines that were approved at a8a5a9bdc; only the recorded Lean scenarios are made again.
- Acceptance there: the same 29 test files → 927 passed; the corpus counts are the same.
- Open: the rebase on main after the landing, with the next revision numbers of `spec/README.md` and EL-COMP-013.

### 2026-12-28T04:15Z · obj-O1-rev-430 · review → done
- Did: independent review of the whole slice at a8a5a9bdc; every later head compared with it. Head reviewed last: 383d5219e on 1a0904e61 (T-P6-454). Each line that it adds or removes in `packages/*/src`, `lean` and `scripts` is the same as at a5ce6bddd. In `verify.ts` it meets the rows of T-P6-441; read, right.
- Acceptance: by the reviewer at a8a5a9bdc, 364 tests passed. On the rebased branch, run by obj-O9 on 19b772277 (the difference to this head is the task file of T-P6-454): 30 files, 957 passed; `tsc`, `verify --gate`, `check-ccr`, `check-lean-seam`, `check-front-hygiene`, `check-translate-imports` → exit 0. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 9e9575ef0f2b0eee75638f11fc98d3bfb89aa26f; base 1a0904e61.
- Baseline-only: no
- Corpus, by the reviewer from the committed reports: 117 functions may stop, 74 cannot; `stops` of every declaration is the same as at a5ce6bddd. Main compares 173 of 173 exported functions with Node now. This replaces "49 of the 74": 70 of the 74 are compared and none has a case outside the model. Each of the 96 reasons that the DRT met is listed in the row of its function. The other four are not exported: `isPlainObject` of three modules, and `visit`.
- 191 theorems lose the boundary `not-compared`: earned by T-P6-412 on main, not by this task.
- Probes, at a8a5a9bdc: 47 declarations of the reviewer's own through `verify`, 40 built, each answer judged by hand and right, "cannot stop" included. In the reviewer's earlier programs that were run in Lean, every function that stopped has a mark. The author's mutants were not repeated.
- Regenerated artifacts: the corpus report, its digest and the recorded Lean scenarios.
- Flakes: none
- Deviations: the three of the entry of 00:58Z, accepted.
- Open: none

### 2026-12-28T05:30Z · obj-O1-rev-430 · done, one commit more reviewed
- Did: read 8d54ea7b7, which repairs the five guards of the repository that this task had turned red. It changes no guard. `ownFunctions` uses the walk of `packages/tsir` and finds the same locals; `emitLanded` is inside `emitExpr` with the same text; a floored division is named `floor(/)` in the report; two lists are added with `pushAll`. Up to d8cbf65ff the lines of `packages/*/src`, `lean/TsLean`, `scripts`, `spec` and `docs` are those approved at a9098a243.
- Acceptance, by the reviewer on 8d54ea7b7: `core-name-guard`, `conversion-point-guard`, `walk-guard`, `spread-calls`, `operations`, `model-stops`, `model-stops-join` → 128 passed. By obj-O9: six gate checks and 152 tests; `spec-readers` was still to run.
- Tree: cef8d64a7c0bb690cd9d20fab749a98347dcfab3; base e2a0490ad.
- Regenerated artifacts: unchanged
- Flakes: none
- Open: none

### 2026-12-28T06:55Z · obj-O3-rev-409 · done, one line more from the gate
- **Did:** `operations.ts` states its layer in `tests/import-layers-translate.test.ts` (ADR-EL-026), `scope`. The gate was red there: the new file stood in no layer. It imports `emission.ts` of that layer, and `scope.ts` makes its `OperationLog`, so no lower and no higher layer fits. The test is green, 15 of 15; no source and no rule changes.
- **review: approved, obj-O1-rev-430**, by reading the line and the imports at f4f87850e.
- **Second line from the gate:** `mutation-emit-translation.test.ts` spells out the record of a declaration, which has the field `operations` since this task: none for a type, and for a constant that is the literal 2 the entry `lit` with `TsLean.JsNum.int`. **Approved, obj-O1-rev-430**: the field records every Lean name that the text of an expression adds; Lean decides afterwards which can stop.
- **Gate:** 28 checks green on the joint head with T-P6-439, T-P6-466 and T-P6-471.
