---
id: T-P6-293
title: "An external is applied to values the model has already simplified (every fraction is one `frac`, no key order, no -0, no function text), so false equalities are proved"
phase: P6
lane: front
status: review
owner: wf202-impl-T-P6-293
claimed_at: 2026-12-26T10:45Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/external-reads.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/external-determinism.test.ts"
  - "packages/translate/src/externals.ts"
  - "packages/front/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/fixtures/external-lossy-arguments/**"
  - "spec/components/013-tsl-report.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/lean-tokens.ts"
  - "lean/TsLean/External.lean"
  - "lean/TsLean.lean"
  - "packages/front/test/fixtures/external-lossy-arguments/**"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/front/test/nondeterministic-externals.test.ts"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/generality/**"
  - "packages/translate/src/program.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/json-stringify-absent.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/reflection-on-const-object-literals.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/library-callback-flows.test.ts"
  - "packages/translate/test/loud-emission-failures.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/test/externals.test.ts"
  - "packages/translate/test/mutation-expr-s04.test.ts"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/front/test/fixtures/fresh-shapes/input.ts"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/tsir/test/builtins-flow-facts.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/tsir/test/decls.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/library-args.ts"
  - "packages/front/test/claimed-element-types.test.ts"
  - "packages/front/test/fixtures/claimed-element-types/input.ts"
  - "packages/front/test/choice-width.test.ts"
  - "packages/front/test/fixtures/choice-width/input.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/rest-function-types.test.ts"
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/spread-with-an-empty-array.test.ts"
  - "packages/translate/test/fixtures/spread-with-an-empty-array/refused.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/fixtures/claimed-element-types/input.ts"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/fixtures/library-callback-flows/input.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-408
---

# T-P6-293 — external over a lossy value

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
No two calls of an external are provably equal in Lean where JavaScript may give two results.

## Why
```ts
export function fixedEq(): boolean { const a = 0.25; const b = 0.75; return a.toFixed(2) === b.toFixed(2) }                                     // Node: false
export function orderEq(): boolean { const x: AB = { b: 1, a: 2 }; const y: AB = { a: 2, b: 1 }; return JSON.stringify(x) === JSON.stringify(y) }  // Node: false
```

Both are accepted. The emitted Lean calls one opaque constant twice on the same argument (`JsNum.frac`, or the same record), so "this function never answers `false`" is a theorem. `ts-lean verify` reported it PROVEN for ten such programs, verdict pass, with no assumption that names the gap: `toFixed`, `toString`, `toLocaleString` (-0), `join`, `JSON.stringify` (fractions, key order, indent), `Object.keys` (key order), `toString` of a function, `Object.isFrozen`.

T-P6-89 asks whether JavaScript fixes the result from the operands. Nobody asks whether the Lean value of an operand keeps everything the result depends on. EL-COMP-013 §3 states the rule ("it must be true of every external that reaches Lean"); the code does not hold it.

**Added 2026-12-26 (orchestrator):** the same loss for an own key that holds `undefined`: `Object.hasOwn({ a: undefined }, "a") === Object.hasOwn({}, "a")` is `false` in Node and "never `false`" is a theorem (`/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W4). It belongs to the list of what an encoding drops, and to the red tests.


## Read first
- `packages/front/src/external-reads.ts` (T-P6-89, T-P6-91), `packages/tsir/src/builtins/catalogue.ts#externalFixity`
- EL-COMP-013 §3; EL-COMP-011 near line 693 (R-Exact fixes the key set, not the order); ADR-EL-008 for `frac`
- T-P5-10, which leaves `JSON.stringify` an external where the order is not known

## Instructions
1. Red first: the ten programs of the inventory (`/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/5-stdlib-host.md` §2, table W1), each with the false theorem as the negative control in real Lean, and the controls that must stay accepted (an external over texts and booleans only).
2. One rule, in one place, default deny: for each operand of an external, what does the encoding drop (the fraction, the sign of zero, the order of the keys, the text or identity of a function, the frozen state), also inside a list, an option, a union and a record. A listed member may say that its result does not depend on what is dropped, with the ECMA-262 clause.
3. A number that is a fraction only at run time is not a reason to refuse the declaration: such a call fails the model (`nonIntegral`) as the modelled forms do, so no claim is made for that input. A loss the run cannot see (key order, sign of zero, function text, frozen state) is refused at its place, unless the program fixes it.
4. Look for the same loss outside externals: a function input (`a:function-input`), an Effect handler and a port operation are also applied to encoded values. Fix it here if it is the same rule, otherwise file it.
5. Say in the handoff how the TSL-C3 census moves, and why each declaration that is lost was not safe.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/external-lossy-arguments.test.ts packages/translate/test/external-lossy-arguments.test.ts packages/tsir/test/external-determinism.test.ts` → exit 0, red before the fix
- [x] The false theorems of table W1 no longer elaborate in real Lean, or their program is refused
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after the regeneration, each lost declaration explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A value for fractions in the model, and models of `toFixed` or `join`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T14:32Z · wf191-impl-T-P6-293 · in-progress → review
- Did: one table says what each ES member reads of each operand (`packages/tsir/src/builtins/external-operands.ts`, default: everything), read by the front end (refusal `TSL-E214`, `external-reads.ts`), the translator (`packages/translate/src/external-operands.ts`, `TSL-E500` for a program that did not come from the front end) and the naming of the constants (`externals.ts`, `program.ts`). For what the encoding drops and the member reads, in this order: (a) the call fixes it (a written fraction, `-0`, `null` or `undefined`): it is in the name of the constant, so two such calls are two constants; (b) the run has it: `lean/TsLean/External.lean` ends the call in a model fault (`nonIntegral`, `signOfZero`), and a callback is first run on every call the member can make; (c) otherwise the call is refused. The callback of `Array.from` and `groupBy` has a flow site now (`flow-facts.ts`): the catalogue said what it receives, and only calls with a receiver were typed. Outside externals (instruction 4), a function input, the handler of a port operation and an operand an Effect row calls are one register entry, `a:function-input.<name>.<n>` (ASSUMED). It now says also that the function tells apart no two values the model holds as one; nothing else has to be filed. Spec: EL-COMP-013 1.28 §3, EL-COMP-008 1.125 (`TSL-E214`), CCR-EL-408.
- Table W1: `toFixed`, `join`, `JSON.stringify` of a number, `toLocaleString`: the calls of the false theorems are applied to different constants, or fail in the model. Key order, `Function#toString`, `Object.isFrozen`, `findLastIndex` with a callback the model cannot run, and an own key that holds `undefined`: refused `TSL-E214`. The negative control of `packages/translate/test/external-lossy-arguments.test.ts` states each false theorem in real Lean: it fails, and holds once the two constants are made one.
- Acceptance:
  - the three files of the first criterion: exit 0. Before the fix the front file has 16 red of 33 (run again with `external-reads.ts` of main), and the translate file did not exist: its false theorems were proved.
  - `node scripts/tsl-census.mjs --corpus generality --check`: exit 0, TSL-C3 124/525 before and after. No scored declaration is lost, and none of `fixtures/apps` (275/335 before and after; 956 theorems PROVEN).
  - `pnpm check`: deferred to the sentinel (§9.2).
- Tests, on this tree: the affected front and tsir list (95 files) 7987 passed; the affected translate and cli list, every `mutation-expr-s*` file included, 1611 passed; the guards and `packages/tsir/test` 2465 passed. Steps 11, 50, 51, 70 to 77, 79 to 86, 88 and 90 exit 0. Spec checks, `check-plan`, `--touches-diff` and `check-lean-axioms TsLean` clean.
- Tree: a963bbd9724002180272290864157edf447b21ac (before this entry); base 4c6cb212b
- hub packages/translate/src/expr.ts: clean with T-P6-243 (`tsl/T-P6-243-text-cast-to-a-tag`). T-P6-228 is merged; its conflict in `iterableList` is resolved here: `ascribed(read, expr.type, ctx)` of that task, then `iteratedList` of this one.
- Baseline-only: no
- Probes: 53 hand-applied mutants of the table, the judgement, the emission, the names, the flow site and the Lean definitions, 52 killed (one more was of code that is deleted now). The survivor removes `params.length !== flow.params.length` of `flow-facts.ts`: no static row passes a callback another value and iterates its first argument, so it is equivalent today. It stays as the default for a new row.
- Regenerated artifacts: four TSIR goldens and `.reports/tsl/drt/pr.json` (the hashes of the programs whose register note is longer), the corpus digest (bytes and hash; claims unchanged). `lean/TsLeanCorpus` unchanged.
- Flakes: none of a test. Step 51 went over my own limits of 500 s and 380 s (load average 35 to 48): `lean/TsLean/Tests/GridDateZones.lean` alone takes 8 minutes of processor time when it is built again. The build ran to its end (exit 0, 8 min 52 s), then the step (exit 0).
- Evidence: this branch
- Deviations:
  1. The sign of a zero is a run-time fault for the members that read it, not a blanket refusal: `x.toLocaleString()` stays, and fails in the model at 0.
  2. A fraction that the program writes is named, not failed: the call has a constant of its own.
  3. A callback is run on every call the member can make, so the model may fail where JavaScript stops earlier. It never answers where JavaScript differs.
  4. `Number.isInteger`, `isSafeInteger`, `isNaN` and `isFinite` read nothing that is lost: each has one answer for all fractions.
  5. Commit 49f273e60 on main added `packages/front/test/lower-panic.test.ts` to `touches` while T-P6-212 held it. I read the list of holders only after the commit. 434172a5b takes it back; the file was edited after T-P6-212 was done (070b0c4de).
- Lost declarations, all in test fixtures, and why each was unsafe: `JSON.stringify`, `Object.keys`, `values` and `entries` of a record of two or more keys, or of an optional key (the Lean record has no order, and no difference between an absent key and one that holds `undefined`); a one-key record that holds `null` or `undefined`; a function replacer, a callback with a rest parameter or with more parameters than the member is known to pass (the model cannot say what it does); a numeric key of `groupBy` (a fraction); a sort by default text of records (each may have its own `toString`); a call of a package function without a contract on an object or a function (it may read anything). `fromTuples` (`Array.from` of tuples to a callback that takes a list) has no conversion: `TSL-E512`.
- Open: A union of string literals as the first argument of `Array.from` with a callback is refused, not typed (sound; no declaration of the corpora has it).
- Next: a new ES member reads everything until it has a row in `GROUPS`; the row cites the clause of its algorithm.
