---
id: T-P6-293
title: "An external is applied to values the model has already simplified (every fraction is one `frac`, no key order, no -0, no function text), so false equalities are proved"
phase: P6
lane: front
status: done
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
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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

### 2026-12-26T14:44Z · wf191-rev-T-P6-293 · review → in-progress (changes requested)
- Reviewed at 9e65b6d25 (base 4c6cb212b). The design holds, but a loss is missing from the list: **the tag of a union variant is not in its Lean structure** (`Record_UX` is `{ v }`, an abbreviation of the shared `Shape_v_…`). Five false theorems of the form "whenever it answers, it answers `true`" elaborate in real Lean on this branch, with no `sorry` (axioms `propext`, `Quot.sound`), by the `twice` lemma of the test; Node answers `false` for each. With `type U = { k: "x"; v: number } | { k: "y"; v: number }` and `type V = { ok: true; v: number } | { ok: false; e: string }`:
  - `const p: U = { k: "x", v: 1 }; const q: U = { v: 1, k: "x" }; JSON.stringify(p, null, 2) === JSON.stringify(q, null, 2)` (key order; `Object.keys(p)` has the same form);
  - the same with `q: U = { k: "y", v: 1 }` (the value of the tag);
  - `JSON.stringify({ k: "x", v: 1 } satisfies U, null, 2) === JSON.stringify({ k: "y", v: 1 } satisfies U, null, 2)` (written at the call: `fixed` has the key `k`, not its value);
  - `const p: U = { k: "x", v: 1 }; const q = { v: 1 }; Object.hasOwn(p, "k") === Object.hasOwn(q, "k")`;
  - `const p: V = { ok: true, v: 1 }; const q: V = { v: 1, ok: true }`, `JSON.stringify` of both.
- Findings:
  - [ ] **F1 (soundness).** `judgeRecord` counts `decl.fields`, which leaves the tag of a variant out: a variant with one other field passes as a one-key object. Count the tag as a key (its order against the others is lost, its presence and its value are not in the encoding), for `json`, `own` and `members`, and wherever the record is nested. In `judge`, a field of an object literal that its declaration does not have (the tag) must put its **value** in `fixed`. A variant without another field needs the tag's value too. Add the five programs to the `DIFFERENT` list or the refused list, with their false theorems.
  - [ ] **F2 (instruction 3).** `Map.groupBy(xs, (x, i) => i % 2)` and `(x) => (x > 1 ? 1 : 0)` are refused `TSL-E214` because the key `may` be a fraction. That is a loss the run sees: such a call must fail the model at a fraction (`nonIntegral`), as `compares` already does with the answer of a comparator. `main` accepts them. The same check of the answer fits the replacer of a string pattern (`answers("text")`).
  - [ ] **F3.** `Object.fromEntries(m)`, `m: Map<string, { a: number }>`, is refused for "keys of an object" although the use `entries` is documented as "each key through ToPropertyKey, each value moved"; and for `Map<string, number>` the emission checks the moved values with `signed`, so a value 0 fails the model. In `judgeType` a `Map` read as `entries` needs its keys as `text` and its values as `carry`, as the array of pairs has.
  - [ ] **F4.** `p.findLastIndex((x) => x > 1)` on `p: readonly [number, number]` is refused because the callback's "calls are not known", while `Array.from(p, f)` lists the same tuple (`isListed`, `listAt`). Extend the receiver to it. If the translator refuses a tuple receiver anyway (`TSL-E500`, as for `p.join()`), say so here and leave it.
  - [ ] **F5 (test row).** Surviving mutant: the row `delete get getOrInsert has set` with `args: ["carry"]`. No test looks up a fraction in a map without one (`m.has(x)` at 0.25, `m` with the key 1). Also show which test kills the removal of `if (isRebinding(call)) return null`: none of the task's files does.
- Reviewer runs: the three acceptance files with `external-operands` and `builtins-flow-facts`: exit 0, 85 passed. `tsl-census --corpus generality --check` exit 0. `--touches-diff`, front hygiene, `typecheck:packages`, the three spec checks exit 0. Tracker diff empty. Pre-merge gate not run (§9 step 2).
- Mutations: 14 applied, 11 killed; survivors: the two of F5, and `terms.args[i]` for `values[i]` in `checkedOperands`, which is equivalent (a callback has no value check).
- Deviations 1 to 5: accepted. Over-refusal (F2, F3) is not covered by them.
- Checked and found right: written key order through `satisfies`, fractional indent, `null` and `undefined` fields, spreads (`spreadMerge` is refused), numeric enums (no value in the subset), string enums and literal unions, a `Date` beside a number, `Set` and regular expressions as text, literal unions of fractions, chains with a callback, monomorphised callers.
- Baseline-only: no

### 2026-12-26T15:22Z · wf191-impl-T-P6-293 · in-progress → review
- Did, by finding:
  - **F1.** A type table answers the tags a record has as a variant (`TypeTable.variantTags`, `packages/tsir/src/decls.ts`; a table that only resolves ids answers "not known", which is read as lost). `judgeRecord` counts the tag as a key for `json`, `own` and `members`, wherever the record is held: with another field its order is lost, so the call is refused `TSL-E214`. Where the order does not matter (`Object.hasOwn`, a source of `Object.assign`) or the tag is the only key, the type says the key and its value, and both are in the constant's name. In an object literal the tag is fixed with its value and its place; any other key the declaration does not have is lost. Programs (a), (b), (e) and `Object.keys(p)`: refused (`tagOrder`, `tagValue`, `booleanTag`, `tagKeys`, `heldTag` of the front test). (c) and (d): two constants (`sameTag`, `sameOwnTag`), with `sameTagOrder`, `sameHeldTag`, `sameOnlyTag`. Each false theorem fails in real Lean, and holds once the two constants are made one.
  - The same cause at the target of `Object.assign`: the row read it as `carry`, but the tag becomes an ordinary field of the merged result. New use `merge`: the values are moved, the tag is fixed (`sameMergedTag`).
  - A variant or a record written where a union or an optional value is held (`JSON.stringify([{ k: "x", v: n }, { k: "y", v: n }] satisfies U[], null, 2)`, `[{ b: n, a: n }, null]`) was refused, although the program fixes all of it. It is judged as written now (check `variant`, `option`).
  - **F2.** `calls` and `callsOn` carry a check of the answer. A fraction as a key of `groupBy` ends the run (`nonIntegral`), and so does one a replacer answers. `Map.groupBy` reads its key as a value (two arrays are two keys, so an object key is refused), `Object.groupBy` as a text. In `External.lean`, `answered` takes the check, and the comparator check of the sorts is the same function now. `fromGrouped` (`container-of-a-claimed-record`), lost in the first round, is accepted again.
  - **F3.** A `Map` read as `entries` has its keys read as text and its values moved: `Map<string, { a: number }>` is accepted, a value 0 or a fraction stops nothing, a fraction as a key does.
  - **F4.** Not extended. The translator has no emission of any external on a tuple receiver (`expr.ts`, `TSL-E500`: "a tuple is a product, not a list"; run again for `p.join()`), so the call would only be refused one step later. The front test pins the refusal (`tuple`).
  - **F5.** The `args: ["carry"]` mutant is killed by the new `lookup` guard (`has(0.25)` on a map with the key 1). `isRebinding` is deleted: no test can kill its removal, because no update of a local builder loses anything (moved elements, integer indices, primitive keys; the `Date` setters are library calls). A test of `external-operands.test.ts` states that for every rebinding member of `Array`, `Map` and `Set`, so a new row that would need an exception is red.
- Acceptance: the three files of the first criterion, with `external-operands` and `decls`: exit 0. `node scripts/tsl-census.mjs --corpus generality --check`: exit 0, committed census unchanged. `pnpm check`: deferred to the sentinel (§9.2).
- Tests: affected front and tsir list (99 files) 8007 passed; affected translate and cli list (93 files) 1611 passed, 1 failed: `container-of-a-claimed-record.test.ts` still expected `fromGrouped` to be refused. Its row is changed and the file passes (5 of 5). Guards, `packages/tsir/test` and `tests/vitest-projects.test.ts`: 61 files, 2478 passed.
- Check-steps, exit 0: 10, 11, 50, 51, 70, 71 (both), 72 to 77, 79, 80 (both), 81 to 86, 88, 90. `typecheck:packages`, front hygiene, `check-plan`, `--touches-diff T-P6-293`, the three spec checks, `gen-lean-tokens --check`, `gen-loop-examples --check`, `check-lean-axioms TsLean`: exit 0. No generated artifact changes.
- Mutations: 42 applied by hand to the new code, 36 killed at first. Of the 6 survivors, 4 are killed by added rows (the target of `Object.assign`, three; the answer of a replacer, one). The other 2 were conditions that decide nothing; both are deleted.
- Tree: 81e644710e0b04344bde17debb9bcf3d63d8774c (before this entry)
- Deviations: `touches` +`packages/tsir/src/decls.ts`, +`packages/tsir/test/decls.test.ts` (plan commit 303aa698d). No other holder.
- Found, not of this task: the result of `Object.assign` read by a field at once (`Object.assign({ w: 1 }, { v: n }).w`) does not elaborate, because the constant's result type is a free variable. `main` emits the same; T-P6-241 has it.
- Baseline-only: no
- Next: against `main` at 92b264b9e the branch conflicts only in the change histories of `spec/README.md` and `spec/components/008-tsl-diagnostics.md` (append-only, §8: keep both, renumber the revision). T-P6-243 and T-P6-301 were merged after the base of this branch; the suites have not run on the merged tree.

### 2026-12-26T16:18Z · wf191-rev-T-P6-293 · review → in-progress (changes requested, second review)
- F1 to F5 of the first review are fixed, and I found no new false theorem (about 75 probe programs: tags through spreads, casts, conditions, narrowing, maps and nested records; both nils through aliases; written and computed fractions; callbacks). The rule is sound. What stops the merge is over-refusal: calls whose callback calls are known are refused, among them the form that EL-COMP-008 itself recommends. The pre-merge gate on the rebased tree shows it (18 failures).
- The branch is rebased by me onto `main` at 53ab2fbe2 (histories: spec 1.418, EL-COMP-008 1.126). Work from this head. Reviewer commits: the row `fromWritten` (kills the mutant that drops `items !== "entries"` in `judge`), and `expected-failures.json` of T-P6-309 without the twenty rows of this task (all twenty are right now; `touches` amended on main, 53ab2fbe2).
- Findings:
  - [x] **F6 (code; `callbackCheck`). A callback whose calls the member's algorithm fixes is refused as "calls not known".** Instruction 3: a loss the run sees stops the run, it does not refuse. Each form is `extracted` on `main` and has a test there. In one general rule (what the callback is given, per member and operand type), not one case each:
    - `Array.from({ length: n }, () => 0)`, `(_, i) => i`, `(x: number | undefined) => …`, `(x: number = 5) => …`, `(x: void) => …`: an exact array-like calls it with `undefined` and each index below ToLength(`length`) (ECMA-262 §23.1.2.1). A fraction as `length` ends the run (`nonIntegral`). This is the "How to fix" text of `TSL-E214` in EL-COMP-008 since T-P6-301 (`Array.from({ length: n }, () => 0)`), so the branch refuses its own advice. `packages/front/src/lower/claimed-results.ts` (T-P6-301) already says what each of these callbacks is given: use the same facts, no second table.
    - `s.replace("a", (m, at, all) => …)` and `replaceAll`: the three arguments of a string pattern are the match, its position and the text (§22.1.3.19, §22.1.3.20).
    - `JSON.stringify(v, (k, x) => …)` with a primitive `v`: one call, with `""` and `v` (§25.5.2).
    - a rest callback (`ys.map((...p) => …)`, `every`, `sort((...p: number[]) => …)`, `replace("a", (...xs) => …)`): the emission adapts it to the calling type, which has a fixed arity (T-CHK-25), so `fn.rest` is no reason to refuse; run the adapted callback.
    - If one of these cannot be run, say why by the algorithm, and correct the advice in EL-COMP-008.
  - [x] **F7 (tests). Pins of `main` are red** and no handoff names them; run the whole `packages/front`, `packages/translate` and `packages/cli` suites before the next handoff, not a chosen list. After F6, change only the ones that are unsafe, each with its reason:
    - front: `choice-width` (`sameWidthKeys`), `claimed-element-types` (the `ok*` rows), `flag-dependent-types` (8 tests: `keysOf*`, `hasOwn*`, `namesOfOptional`, `propertyIsEnumerableOfOptional`), `rest-function-types` (`okReplaceRest`), `rest-params` (`Array.map`, `Array.every`), and this task's own `overwrites` (no diagnostic has the message the test expects on the rebased tree, though the code is still `TSL-E214`; T-P6-301 refuses `Object.assign` of claimed types: check which rule speaks first).
    - translate: `claimed-element-types` (`filled`, `counted`, `absent`, `defaulted`, `replaced`, `replacedEither`), `rest-params` (the rest comparator of `sort`).
    - cli: `reliance-id-collision` (`keys`; the declaration is gone from the report).
    - The key-order and optional-key ones (`Object.keys` of two keys, `hasOwn` of an optional key) look rightly refused. Give the tests of the other subject (the flags, the reliance ids, the width) a program that stays accepted, so that they still test it. Amend `touches` for these files.
- Reviewer runs before the rebase: the three acceptance files with `external-operands`, `decls`, `builtins-flow-facts`: exit 0, 127 passed. `tsl-census --corpus generality --check`: exit 0. `--touches-diff`: exit 0. Tracker diff empty.
- Gate after the rebase: `typecheck:packages`, front hygiene, `check-plan`, `--touches-diff`, `check-lean-axioms TsLean`, the three spec checks, the guards, the listed files, the census and the four generators with `--check`: exit 0. Static steps: exit 3 (their pass). Steps 50, 51, 53, 71 (both), 72, 73, 75, 76, 80 (both), 81, 88, 89-unsound-programs, 90: exit 0. Suites: tsir 2217 passed; front 15 failed of 11138; translate 2 failed of 4569; cli 1 failed of 995.
- Mutations: 21 applied to the new code, 20 killed; the survivor is killed by the added row.
- hub packages/translate/src/expr.ts: clean with T-P6-251.
- Baseline-only: no

### 2026-12-26T19:25Z · wf191-impl-T-P6-293 · in-progress → review
- Did, by finding:
  - **F6.** One reading of what a library callback is given, `handedByOperands` (`packages/tsir/src/builtins/flow-facts.ts`), beside the rows of the catalogue. The claims of T-P6-301 (`claimed-results.ts`, whose own copy is gone), the calling type and `callbackCheck` all read it.
    - `Array.from({ length: n }, f)` written at the call: `undefined` or the value given there, and the index, for each index below ToLength(`length`). A fraction as `length` ends the run. A tuple of unlike members and `{ length: 2, 0: "a" }` too: each element is converted to the type the parameter declares.
    - `replace` and `replaceAll` of a text: the match, its position, the text, at each match (`TsLean.External.positions`, tested against Node). A regular expression stays refused: nothing says where it matches.
    - `JSON.stringify(v, f)`: one call when `f` answers a scalar, and `v` is a scalar or unread. An answer that is an object is visited, so it stays refused.
    - A rest parameter takes all that is passed; a parameter past it gets `undefined`; an optional callback is run when it is there. `Map#forEach` and `Set#forEach` have their row.
    - A parameter the callback leaves unread has the type of what it is given (`(_: string, i) => i`), as T-P6-301 already accepts it.
    - `External.lean`: the 16 numbered variants (`called0` to `compared2`) are five functions that take the call as a function.
  - **F7.** Still accepted, pins of `main` unchanged: the `ok*` rows but two, `okReplaceRest`, `Array.map`, `Array.every`, all of translate `claimed-element-types`. Two pins this branch had weakened are those of `main` again (`block-lambda` `mapRest`, `json-stringify-absent` `textReplacer*`).
    - Refused, with the reason in the test: `Object.keys` of two keys and every optional-key read of `flag-dependent-types` (`{}` and `{ a: undefined }` are one value); `okValuesAbsent` and `okAssignExact`, now `keysValuesAbsent` and `keysAssignExact`, for the same reason.
    - A program that stays accepted: `sameWidthKeys`, `keysOfRequired` and the reliance row `keys` have one key. `overwrites` has a target without the key, so this task's rule speaks.
    - The rest comparator of `sort` is pinned at `External.compared`. `arityMoreSort` and `arityMoreSome` were refused `TSL-E512`; they are emitted, with `undefined` past what the member passes.
    - `conversion-point-guard`: one more caller of `conversion(`, for an element handed to a callback, which is no TSIR expression (as T-P6-258).
- Acceptance: the three files of the first criterion, with `external-operands` and `builtins-flow-facts`: exit 0, 129 passed. `tsl-census --corpus generality --check`: exit 0. `pnpm check`: deferred to the sentinel (§9.2).
- Suites through the queue, on this tree: front exit 0, 11157 passed; cli exit 0, 995 passed; tsir exit 0, 2222 passed; translate exit 1, 4602 passed, 2 failed, both in `false-theorems.test.ts` (`await_module_object`). That is T-P6-379, a defect of `main`: `unsound-programs` leaves `ro.v = 5` in a module of the same worker. The file alone: 11 passed.
- Check-steps, exit 0: 10 to 13, 50, 51, 53, 70, 71 (both), 72 to 77, 79, 80 (both), 81 to 86, 88, 89 (both), 90. Guards with `scale-bound`, `pipeline`, `vitest-projects`: exit 0, 344 passed. `typecheck:packages`, front hygiene, `check-plan`, `--touches-diff`, the three spec checks, `check-lean-axioms TsLean`, the four generators with `--check`: exit 0.
- Tree: f5dee559d0d9c46d99b0076c242994344d04dc4e; base 6d9e24026 (before this entry)
- Baseline-only: yes (the two of T-P6-379)
- Probes: 29 mutations of the new code by hand, 26 killed. Two survivors decided nothing and are deleted (`member !== "from"`, `max 1` in `positions`); the third (an element converted with a key it may have unseen) is killed by a new row, `TSL-E512`.
- Regenerated artifacts: the digest and `verify/report.json` (820 bytes, the note of `a:function-input`); verdict, steps and summary are equal. Goldens, corpus and loop examples unchanged.
- Flakes: none
- Evidence: records b357517adc433f4c (front), ea9b392bffe9b4aa (cli), 8fa3c680d6811c46 (tsir)
- Deviations:
  1. `const o = { length: n }; Array.from(o, f)`, which `main` accepts, is refused `TSL-E214`: the type of `o` does not say which indexes it has. The front end can show that `o` is exact, but the rule is in `ownership/exact.ts`, which T-P6-297 holds. Filed as T-P6-355; EL-COMP-008 says to write the object at the call.
  2. Estimate miss: four more source files. `claimed-results.ts` and `lower/expr.ts` were edited a few minutes before their amendment on main; nobody held the first, and the second is a hub.
- Open: T-P6-355.
- Next: against `main` at f02450498 the branch conflicts only in the histories of `spec/README.md` and EL-COMP-008 (§8: keep both, renumber). Hubs: `front/src/lower/expr.ts` is clean with T-P6-263, `translate/src/expr.ts` with T-P6-340. The digest needs its generator after the rebase.

### 2026-12-26T19:49Z · wf191-rev-T-P6-293 · review → in-progress (changes requested, third review)
- F6 and F7 are fixed, and the one reading of a callback's calls (`handedByOperands`) is right in every form I probed. A soundness hole of F1's kind remains, so the task cannot merge. The branch is rebased by me onto `main` at 58682a33d (histories: spec 1.425, EL-COMP-008 1.129; EL-COMP-013 cites 1.129; the digest and the verify report were generated again and did not change). Work from this head.
- Findings:
  - [x] **F8 (soundness). What only the TYPE of a moved operand says is lost when the result, or the callback, has another type.** `carry`, `iterate`, `entries` and `own` answer `KEPT`: "it looks at nothing of it". But the record of a variant has no tag, and the constant's signature holds each record type as a variable (`α0`, `α1`), so a list of `X` and a list of `Y` are one term at one constant, while the result is a `U` whose tag is then read. The same holds of which nil a record's field holds. With `type X = { k: "x"; v: number }`, `Y` the same with `"y"`, `U = X | Y`, `f = (u: U): string => u.k` and `first = (xs: readonly U[]): string => xs.map(f).join()`, each program below is extracted, Node answers `false`, and "whenever it answers, it answers `true`" is proved in real Lean on this tree (axioms: `propext` only):
    - `Array.from(p, f).join() === Array.from(q, f).join()`, `p: readonly [X, Y]`, `q: readonly [Y, X]` (the operand is handed over as the bare product, and `f` is not adapted: the path F6 added);
    - the same with `Array.from({ length: 1, 0: { k: "x", v: 1 } satisfies U }, f)` against `"y"` (F6 too);
    - `first(Array.from(p)) === first(Array.from(q))` for the two tuples, and for the literals written at the call (`[{ k: "x", v: 1 }, { k: "y", v: 1 }] satisfies [U, U]` against the other order);
    - `Array.of<U>(x)` against `Array.of<U>(y)`;
    - `Array.from<U>(xs)`, `xs: X[]`, against `Array.from<U>(ys)`, `ys: Y[]`;
    - `Object.values<U>({ a: x })` against `Object.values<U>({ a: y })`;
    - `Map.groupBy<string, U>(xs, h)` against `(ys, h)`, `h = () => "a"`, read through `.get("a")`;
    - no tag: `Array.from<B>([{ a: null }])` against `Array.from<B>([{ a: undefined }])`, typed `{ a: string | null }[]` and `{ a: string | undefined }[]`, `B = { a: string | null | undefined }`, read by `u.a === null`.
    `Object.fromEntries<U>(pairs)` and `Array.from<U[]>(xss)` emit the same constant at the same operand (my proof script did not close these two; they are the same defect).
    One rule, not a case for each member: a moved operand either lands converted at the type its place has in the result or in the callback (as the arguments of `concat`, `with`, `toSpliced`, `reduceRight` and the answer of `Array.from<number, U>` already do, which I checked are right), or what its type alone says (the tags and the nils of the records it holds, at any depth) is in the constant's name (`fixed`), as `merge` does for the target of `Object.assign`. The default for a type that says something its encoding does not is deny. Correct the description of `carry` and `iterate`, the comment on the record in EL-COMP-013 §3 if the decision changes, and add these programs to `DIFFERENT` with their false theorems.
  - [x] **F9 (test row).** Surviving mutant: `arg.type.rest === true ||` removed from `withUnreadParameters` (`claimed-results.ts`). No test has a rest callback that leaves its list unread (`Array.from(xs, (...p: number[]) => 1)`). Add the row, or delete the condition if it decides nothing.
- Checked and found right: spreads into a literal (refused, T-P6-263 merged), a variant with its tag written over, `{ length: n }` with given and absent indices, `length: 0`, a fraction as `length`, unlike tuples and a wider record handed to a narrower parameter, `replace` on an optional and on a literal-union receiver, regular expressions, optional and padded parameters, `null` answers of a replacer, fractional answers. `Array.from({ length: n, 0: "a" }, (_, i) => i)` is refused `TSL-E512` (it is safe, so an over-refusal; `(_?: string, i)` is accepted). It is a small gap, not a finding.
- Reviewer runs on the rebased tree: every test file of the diff, the acceptance files, the pins of F7, `unsound-programs`, `scale-bound`, `pipeline`, `vitest-projects` and the guards: exit 0, 50 files, 2199 passed. `typecheck:packages`, front hygiene, `check-plan`, `--touches-diff`, the three spec checks, `tsl-census --corpus generality --check`: exit 0. Tracker diff empty. The package suites and the static steps of §9.2 were not run (they belong to the pre-merge gate, §9 step 2.5).
- Mutations: 17 applied to the code of F6, 16 killed; the survivor is F9.
- Deviations 1 to 5: accepted. T-P6-297 is merged now, so T-P6-355 is no longer blocked by it.
- Baseline-only: no

### 2026-12-26T21:41Z · wf202-impl-T-P6-293 · in-progress → review
- Taken over from wf191-impl-T-P6-293 (plan commit 0c3ca43b9). Rebased onto `main` at ae3eb0611 (histories: spec 1.428, EL-COMP-008 1.131; EL-COMP-013 cites it).
- **F8, one rule for every member.** What a TYPE says and its encoding does not is in the constant's name, whatever the member does with the operand: `typeSays` (`packages/tsir/src/builtins/external-operands.ts`), applied by `told` to the receiver, to each argument at the type it is encoded at, and to the result of every external call, apart from the table of the members. No row can switch it off, so a new member has it.
  - It says, at any depth: the tag of a variant (inside its union only what else it says), which nil a field, an alias or a member of a union holds, a plain object where a `Map` has the same encoding, an empty tuple (a `Unit`, as `undefined`), a rest parameter, the class of a library value. A declaration met again is named by its number, so the text is linear in the type and ends for one that holds itself.
  - Of the two ways the reviewer names: an operand that lands converted is encoded at the type of its place, and that encoding has the tag. All others are named.
  - Deny by default: a type of which nothing is known (a missing declaration, a record to which two unions give two tags at one key) is lost, `TSL-E214`, and `TSL-E500` in the translator. The census and the corpus have none, so nothing is lost there and no task is filed.
  - The type of the result counts too, which the finding did not have: `Array.from<(x: X) => string>(fs)` and `Array.from<(y: Y) => string>(fs)` on one list of functions of `U` were one term (`movedFunctions`).
  - Gone, because the rule covers them: the use `merge`, the tag text of `judgeRecord`, and `nils`. `JSON.stringify` of a one-key record that may hold `null` is accepted again (`whichNil`): the type says which nil it is, and that is in the name.
- Tests for F8:
  - The walk in `external-operands.test.ts` takes every row of the catalogue and one package function, puts two operands of one encoding and two types in each place (receiver, argument, each with and without a callback, the result), and asks for a refusal, two names, or one converted type. Each of the twelve things a type says is walked at the operand itself; only the tag is also walked inside the eleven holders.
  - The programs of the finding are in `external-lossy-arguments` of the translator (`moved*`, 14 programs, `Object.fromEntries` and the list of lists among them). Each false theorem is proved in real Lean once the two constants are made one, and does not elaborate as emitted. For the three with a callback, that failure is a `whnf`/`isDefEq` timeout, not a type mismatch; the test also checks that the two constants differ.
- **F9.** `mappedRestUnread` kills the mutant (the module does not elaborate without the condition); `restUnread` is its front row.
- Acceptance: the three files of the first criterion: exit 0. `tsl-census --corpus generality --check`: exit 0, on the final base. `pnpm check`: deferred to the sentinel (§9.2).
- Tests on the final base: the task's files, `verify` (the digest), `unsound-programs`, `externals`, `nilable-externals`, `opaque-entries`, `accepted-then-rejected`, `recorded-tsir`, `recorded-tsir-fresh`: green. `receiver-mutation`: 1 red, see Baseline.
- Tests before the two last rebases, not repeated after them:
  - 198 files (every test that names an external, all `mutation-expr-s*`, the guards): 10208 passed, 1 failed, the same one.
  - `scale-bound`, `pipeline`, `suite-record`, `vitest-projects`, `claimed-element-types`, `decls`, `builtins-flow-facts`: passed. The 41 translator tests that then read recordings: passed.
  - Check-steps, exit 0: 10 to 13, 50, 53, 70, 71 (both), 72 to 74, 77, 79, 82 to 86, 88, 89-unsound-programs, 90.
- On the final base, exit 0: `typecheck:packages`, front hygiene, `--touches-diff`, the three spec checks, `check-lean-axioms TsLean`, the generators of goldens, corpus and loop examples with `--check`. No golden, corpus file, digest or census changes in this round.
- Mutations by hand, about 50 of the new code. Five survived at first: four are killed by added rows (a lost type, the receiver of a chain, the lost result in both packages), and one decided nothing (`f.type` replaces `fieldValueType(f)`). None survives now.
- Regenerated: `packages/translate/test/recorded` (`record-tsir.mjs --all`). The changes reported by `--check` are the note of `a:function-input` and the fixtures this task edits; I read its first difference of each recording, not the whole documents.
- Tree: 1cbcbab739cb329994a69658e2b9bd6c87cd4db5 (before this entry)
- Baseline-only: yes, for the runs above. `packages/front/test/receiver-mutation.test.ts` "is set by no production source" was red on `main` since T-P6-363; cce7c6089 on `main` corrects it. The branch is rebased onto that after the runs above, and the file is green there.
- hub `packages/front/src/lower/expr.ts`: clean with T-P6-218. `packages/translate/src/expr.ts`: no other active holder found.
- Flakes: none
- Deviations: `touches` +`packages/translate/test/recorded/**` (b9b59139f) while T-P6-364 and T-P6-366 listed it too: it is generated, and the other tasks amended it in the same way. After a rebase the reviewer runs `node scripts/record-tsir.mjs --check`, and `--all` if it is stale.
- Open: T-P6-355 (from the second round).

### 2026-12-26T21:52Z · wf202-rev-T-P6-293 · review → in-progress (changes requested, fourth review)
- Reviewed at cc8a5750a. F8 and F9 are fixed, and one rule for every operand and for the result is the right design. Two false theorems of the same form remain: each program below is extracted, Node answers `false`, and "whenever it answers, it answers `true`" is proved in real Lean on this tree by `twiceRead` (axioms: `propext` only). Not rebased.
- Findings:
  - [x] **F10 (soundness, code of this round). The numbers of `typeSays` collide.** A declaration met again is written `"<n>"`, where `n` counts every declaration met, those that say nothing included. The text shows nothing of those, so two types with a different number of them give one text. A union of string literals is an `enum` declaration, a `string` is none, and both are `JsString` in the shape:
    - `type P = { a: "m" | "n"; b: X; c: Y; d: X }`, `type Q = { a: string; b: X; c: Y; d: Y }`, `type R = { a: string; b: X; c: Y; d: U }`. Both `P` and `Q` say `{"b":{"k":"x"},"c":{"k":"y"},"d":"2"}`. With `rd = (xs: readonly R[]): string => xs.map((r) => r.d.k).join()`, `rd(Array.from<R>(xs)) === rd(Array.from<R>(ys))` for one `P` and one `Q` calls `ext_es_ArrayConstructor_from_89ec52b4` twice at one operand.
    - Rule: a reference must name something that the text itself shows (for example the number is written with the text it stands for, `1={…}`), so that the text can be read back without the declarations. Add the program to `MOVED`, and a row of `external-operands.test.ts` with a silent declaration before the repeated one.
  - [x] **F11 (soundness, `main` has it too). A key the operand's type does not declare is lost, and the type of the result declares it.** The header of `external-operands.ts` lists the undeclared key among what an encoding drops, and `carry`, `iterate`, `own` and `entries` answer that nothing is read of it. With `type V = { v: number }`, `type W = { v: number; k?: "x" | "y" }`, `kk = (ws: readonly W[]): string => ws.map((w) => w.k ?? "none").join()`, and `x: V = px`, `y: V = py`:
    - proved: `kk(Array.from<W>(xs)) === kk(Array.from<W>(ys))` (`xs: V[] = [px]`, `ys: V[] = [py]`) and `kk(Object.values<W>({ a: x })) === kk(Object.values<W>({ a: y }))`;
    - the same constant at the same operand, not proved by me: `Map.groupBy<string, W>(xs, h)`, `Object.fromEntries<W>(pairs)`, `Array.of<{ i: W }>({ i: x })` (nested), and `Array.of<N>(x)` with `N = { v: number; a: number } | { v: number }`, told apart by `"a" in n`.
    - `const ws: W[] = xs`, `[].concat(xs)`, `with(0, x)`, `reduceRight<W>` and `Array.from(xs, f)` with `f: (w: W) => …` are refused `TSL-E305` for this reason: they have a flow site. The members that move a value to a type argument the program writes have none, so R-Exact never sees the flow from the type of the operand to the type of the result.
    - Rule: that flow is judged like any other (a flow site from the element or value of the operand to its place in the result, or the same question in `externalOperands`, answered `keys`), at any depth and for a union told apart by a key. Default deny for a member that moves and has no known place. If the fix needs `packages/front/src/ownership/exact.ts`, check its holders first (§6 step 3).
  - [x] **F12 (test rows).** Two surviving mutants of `typeSays`: `says(arg, false)` made `true` for the arguments of a `lib` type, and `says(m, false)` made `true` for the members of a `typeofUnion`. The third survivor, the text of a map's key dropped, looks equivalent today (a key is a primitive, and a nil key is refused `TSL-E205`): add a row or say so at the line.
- Checked and found right: `X[]` against `Y[]` moved to `W` (two constants), `Array.of` of `null` against `undefined`, unions that differ in the name of the tag field only (two Lean types: it is in the key of the shape), enums, a nil as a key of a `Set` or a `Map` (refused), class instances and tested `unknown` elements (refused), functions moved to a wider or narrower parameter.
- Reviewer runs: the three acceptance files with `external-operands`, `decls`, `builtins-flow-facts`: exit 0, 155 passed. `tsl-census --corpus generality --check`: exit 0. `--touches-diff`: exit 0, 92 paths. Tracker diff empty. The cheap gates and the pre-merge gate were not run (§9 step 2.5: only for an approval).
- Mutations: 19 applied to `typeSays`, `tagsOf` and `told`, against `external-operands.test.ts` and the front `external-lossy-arguments.test.ts`: 16 killed, 3 survived (F12).
- Deviations 1 to 6: accepted. The first difference of each recording is not enough to read a regeneration, but `recorded-tsir-fresh` compares the whole documents.
- Evidence: the probe programs are in `.tmp/r4`, `.tmp/r5` and `.tmp/r6` of the worktree; `node --experimental-strip-types .tmp/rprove.mts .tmp/r5` proves the three theorems.
- Baseline-only: no

### 2026-12-26T23:46Z · wf202-impl-T-P6-293 · in-progress → review
- Rebased twice, onto `main` at 5414bdaa3 (histories: spec 1.429, EL-COMP-008 1.132; EL-COMP-013 cites it). The one text conflict outside the histories was `expected-failures.json` (`main` moved `h27a2` to T-P6-241; kept).
- **F10.** A declaration that is met again is written once as `#n=` and its text, and `#n` after that. `n` counts only those, in the order the text has them, so a declaration that says nothing moves no number, and the text can be read back alone. `movedCounted` is in `MOVED`; the row in `external-operands.test.ts` has a silent declaration before the repeated one.
- **F11, one question for every member.** `movedUnseen` in `external-operands.ts` compares each value a member may take from an operand (the operand, its elements, the values of an object it reads by key) with each place in the type of the result. When the value may hold a key that its type does not declare and the place does, at any depth, the operand is lost (`keys`): `TSL-E214` in front, `TSL-E500` in the translator. No row of the table of members says where a member puts a value, so an unknown member is refused.
  - A place that shows every key counts: `unknown`, `{}`, a plain object. A function is compared from the other side for its parameters. A union told apart by `in` is compared variant by variant.
  - Exempt: an object or a list written in the call, for the keys it leaves out; an object that `Object.assign` merges (exact, `TSL-E305`); a call where a callback makes the result, which has its own flow site.
  - `exact.ts` is held by T-P2-152 (claimed), so the question is in `externalOperands`, the second way the finding names. No change of `touches`.
  - All the programs of the finding are refused now, and `Object.entries`, `Object.groupBy`, `flat`, `findLast` with a predicate and `Array.of<unknown>` too.
- **F12.** Rows for the arguments of a `lib` type and for the members of a `typeofUnion`. The text of a map's key has a row too, with a key the front end refuses today; the line says so.
- Two pins change from accepted to refused, both `findLast` with a predicate that adds a field: `lastAdded` and `okFindOptional`/`okLastAdded` (`claimed-element-types`, both packages; the front ones are now `keysLastAdded`, `keysFindOptional`), and `lastOf` (`container-of-a-claimed-record`). These programs read only fields the list declares, so they are over-refusals; `find`, which is modelled, still accepts them.
- Tests on this base: 418 files (every test file that names an external or `E214`, the guards, `scale-bound`, `unsound-programs`, `ownership-exact`, the tests of `unknown`, all tests that read recordings): 13203 passed, 1 failed. It was `name-capture`, which asked for a recording of `external-lossy-arguments`; recorded, and the file is green alone after that. Before the rebases 264 files had 2 failures, the translator pins above.
- Mutations by hand, before the rebase (it changed nothing in `external-operands.ts`): 96 of the new code and of `typeSays`, on `external-operands` and the front `external-lossy-arguments`. All are killed now; "the operand itself is always given" is killed by the front `claimed-element-types` only. The first runs left about 25 survivors: rows were added, or the code that decided nothing was deleted. A first result of three mutants was void (two runs overlapped on the file); they were run again alone.
- Exit 0 on this base: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-293`, the three spec checks, `record-tsir.mjs --check`, check-steps 72, 74, 77, 85, 89-unsound-programs. On the first rebase, from which only tests, recordings and plan files differ: `tsl-census --corpus generality --check`, `check-lean-axioms TsLean`, check-steps 71-tsir-determinism, 73, 90.
- `pnpm check`: deferred to the sentinel (§9.2).
- By mistake I ran `run-check.mjs --list`, which is no option and starts the whole chain. It stopped in the static steps when its output closed (steps 10 to 14 had passed); nothing of it is left running, and it changed no file.
- Specs: EL-COMP-013 §3 (a paragraph) and the row of `TSL-E214` in EL-COMP-008, under the open CCR-EL-408.
- Tree: 2ed36f11581838d908a4a7124fe611f1ca21706c (before this entry)
- Recordings: made again with `--all` after each rebase. I compared every changed document with `main`: most differ only in the note of `a:function-input` and the hash. The others have declarations refused `TSL-E214` that this task refuses (`unsound-programs`, `false-theorems`, `container-of-a-claimed-record`, `flatmap-result`, `array-to-sorted`, `flag-dependent-types`, `spread-with-an-empty-array`), and one accepted, `r6.ts#f4`, whose callback leaves its `unknown` element unread (F9). Only `lastOf` is of this round.
- Baseline-only: no
- Flakes: none
- Deviations: more is refused than is unsound: the pins above; a value of the narrower type that is exact but not written in the call (`const x: V = { v: 1 }; Array.of<W>(x)`); a conditional of two literals; a list with a spread. Remedy, in the diagnostic: assign to the wider type first, where `TSL-E305` decides.
- Open: T-P6-355 (from the second round).

### 2026-12-27T00:48Z · wf202-rev-T-P6-293 · review → done (approved, fifth review; merge first, PROTOCOL §9.2)
- F10, F11 and F12 are fixed, by one question for every member. I found no false theorem in about 100 probe programs of this round: values moved through `Array.of`/`from`, `Object.values`/`entries`/`fromEntries`, `groupBy`, `flat`, spreads, conditionals, functions, maps, callbacks with a wider parameter, and type predicates before and after the call. Every program that moves a value to a type with a key it may hold unseen is refused (`TSL-E214`, `TSL-E305`), or has no emission (`TSL-E500`).
- One gap in the rule, without a false result today: `mayGainKey` asks for the fields of a variant, not for its tag. Only a type predicate or a parameter of a method can bring that about. The translator refuses a read of a tag a predicate claims, and a call of a method that a value holds is refused (`TSL-E213`, `TSL-E309`). The comment of the function says so, and OBJECTIVES O8 has the program (*Found on the way*), to be closed before such calls are translated.
- Added by me (no change of the rule):
  - `external-operands.test.ts`: an element of a written list or tuple is judged at the type it lands at. It kills `src.elems[i] ?? item.value.type` → `item.value.type`, which survived, and `held[0]!` → `item.value.type`.
  - The front suite was red at `spread-with-an-empty-array.test.ts` (`keysExact`, a pin of T-P6-263 that no handoff names): `Object.keys` of a record of two keys is refused, as designed. The control has one key now, and `keysOrder` pins the two. `touches` amended on main (2aa4eac6f).
- Acceptance: the three files of the first criterion, with `external-operands`, `decls`, `builtins-flow-facts` and the front `claimed-element-types`: exit 0, 277 passed. `tsl-census --corpus generality --check`: exit 0.
- Mutations: 48 applied to `typeSays`, `mayGainKey`, `movedUnseen`, `partsOf`, `placesOf`, `holdsKeys` and `externalOperands`: 47 killed, the survivor by the added row.
- Rebased twice. R4: goldens, corpus, loop examples, tokens and digest unchanged; recordings made again (`--all`): the note of `a:function-input` in two recordings of the CLI tests that T-P6-370 added, and the edited fixture. `record-tsir --check` on the merged tree: exit 0, 401 recordings.
- `node scripts/compare-outputs.mjs`: 125 of 615 programs changed (outcome 50, TSIR 99, Lean 53); 2 new, 0 gone.
- Gate, on the tree before the last rebase: suites tsir 2229 passed (727b05f4768cf9e1), front, whole (`--parts` exit 3), 11677 passed (1a0e37c4b8ad9615), translate 4795 passed (574e217c81249652), cli 1045 passed (19ffe763a891ed48). Check-steps 50, 51, 53, 71 (both), 72, 73, 75, 76, 80 (both), 81, 88, 89 (both), 90: exit 0. Spec checks, front hygiene, `check-lean-axioms TsLean`, `--touches-diff`: exit 0. Tracker diff empty.
- After the last rebase (T-P6-335, T-P6-380, T-P6-381 in the type mapper and `convert.ts`): the translate suite again, 4805 passed (c3c7ab4bee578d06); 111 files of front, tsir, cli, drt and the guards, 4804 passed; `typecheck:packages`, goldens, corpus and loop examples `--check`: exit 0; the static steps of §9.2: exit 3 (their pass). The whole front and cli suites were not run again on that tree.
- Deviations: the over-refusals are accepted: they are loud, the remedy is in the diagnostic, and no declaration of the census is lost. The stash is not of this task.
- `pnpm check`: deferred to the sentinel (§9.2).
- Baseline-only: no
- Flakes: none
