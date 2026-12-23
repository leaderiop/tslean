---
id: T-P6-91
title: "What a theorem over a function-typed parameter or a port operation says of a JavaScript function that answers two equal calls differently: `f() - f()`"
phase: P6
lane: front
status: done
owner: wf135-impl-T-P6-91
claimed_at: 2026-12-23T06:15Z
size: M
priority: critical-path
depends_on: [T-P6-89]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/front/test/fixtures/function-parameter-determinism/**"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "packages/front/src/external-reads.ts"
  - "spec/components/009-drt-encoding.md"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/front/test/port-operation-contract.test.ts"
  - "packages/front/src/adapters/effect.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-371
---

# T-P6-91 — function-typed inputs that are not functions of their arguments

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf132-impl-T-P6-89, from T-P6-89's Instruction 2 (a method of a value the program is handed).

## Goal
The report of a declaration that calls a function it is given (a function-typed parameter, a field or a collection element of one, a port operation) says that the function is assumed to answer equal calls equally, or the declaration is refused where two such calls could be compared.

## Why
T-P6-89 refuses a call of an external whose result its operands do not fix. A function the program is handed is no external: `viaFn = (f: () => number): number => f() - f()` is extracted with no diagnostic and no located assumption (measured on T-P6-89's branch). In Lean `f` is a function, so any value `f () - f ()` returns is 0 or NaN for every `f`; in Node `viaFn(Math.random)` is not. A verified caller cannot pass such a function (its body is judged, and a clock reader used as a value is refused, `TSL-E214`), so the gap is a call from code outside the program, and a Layer's handler for a port operation. EL-COMP-013 §3 states the limit in prose since T-P6-89; no register entry does.

Measured on the committed corpora with a TSIR walk: no function of the corpus (191 functions), std-semver, tempo or zod has a function-typed parameter or calls a local function value; 4 corpus functions call a port operation.

## Read first
- [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md) (H-18 (a)), T-P6-89, EL-COMP-007 §9 (*A port operation*, the ASSUMED contract), EL-COMP-013 §4 (the register), `packages/front/src/ownership/external.ts` (known function values)

## Instructions
1. Prove the equality in Lean for `viaFn` and for a port operation called twice, and record what `ts-lean verify` lists for each.
2. Decide between a located reliance (a register entry at each call of a function value of unknown body, as realm.6 to realm.8 have) and a refusal of two such calls in one run; prefer the reliance, the outcome of a single call is unaffected. A new kind of register entry changes the claim vocabulary: use an existing kind if its text can say it.
3. The generators of the DRT pass deterministic functions: say so where the DRT states what it does not cover.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/function-parameter-determinism.test.ts` → exit 0: a parameter, a field, a port operation, a known function value (no entry)
- [x] `ts-lean verify` lists the reliance for a theorem about `viaFn`
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A model of a stateful function.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T07:26Z · wf135-impl-T-P6-91 · in-progress → review
- Did: each call of a function a declaration is given relies, located, on that function answering equal calls equally: one `external` assumption `a:function-input.<name>.<n>` (`functionInputAssumptions`, `packages/front/src/external-reads.ts`; attached in `extract.ts`; the Effect half is `EFFECT_APPLICATIONS` in `adapters/effect.ts`). No declaration is refused, no kind and no report key is added. Spec EL-COMP-013 §3 (table) and §4, EL-COMP-009 §8.6, CCR-EL-371.
- **Instruction 1, measured before the rule.** For `viaFn = (f: () => number) => f() - f()`, for a caller of it, and for a port operation called twice, `∀ v, … = pure v → v = .int 0 ∨ v = .nan` was proved (for the port, given that the operation answers a value), and `ts-lean verify --project … --proofs …` reported all three PROVEN, `kernelChecked`, on `a:realm.1` to `a:realm.8` and `b:model-fault` (the port also `a:effect.sequential.viaPort`). Nothing said two calls are equal. After the rule the same theorems are PROVEN and list `a:function-input.viaFn.1` and `.2` (`viaFn` and its caller) and `a:function-input.viaPort.1` and `.2`.
- **Instruction 2.** The reliance, with the existing kind `external`: its text says it. What has an entry: a call of a value that can come from a parameter, a field, an element, or the answer of such a function; a library member that calls the operand it is handed; every port operation call; the run of an Effect value the program does not build (an Effect is a function of its services in the model, so `yield* e` twice is the same fault). A function whose every value is a lambda or a declaration of the program has none.
- **Instruction 3.** A new entry of `BLIND_SPOTS` (`packages/drt/src/run.ts`) and EL-COMP-009 §8.6.
- Counts: corpus 5 entries on 4 functions (`Directory.findUser`, `checkout`, `activate` twice, `SignatureHistory.signaturesFor`), all port operations. compare-versions, luxon, std-semver, tempo, zod: 0.
- Acceptance and pre-review gate (suites run before the last two rebases, which brought plan files only):
  - `npx vitest run packages/front/test/function-parameter-determinism.test.ts` → exit 0. A field is read into a local or a pattern first: `b.now()` itself was already refused, `TSL-E214`
  - `ts-lean verify` lists the reliance for a theorem about `viaFn` → above, and without Lean in `packages/cli/test/function-input-register.test.ts`
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 on the committed files; the 4 changed goldens gain exactly the 5 entries; the Lean corpus is unchanged
  - `npx vitest run packages/front packages/cli packages/drt packages/translate packages/tsir packages/smt` → exit 0, 553 files, 16683 passed
  - `TSL_CHECK_PROFILE=ci npx vitest run tests` → exit 1, 1156 passed, 3 failed: the three KNOWN-FAILURE rows of evaluate-decision.differential
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-91`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - check-steps 10 to 14, 60, 67, 70, both 71, 72 to 76, 78, 79, both 80, 82 to 86, 88, 89, 90 → exit 0
  - `pnpm check` → deferred to §9 step 5
- Regenerated: digest, claims part: `register` gains the 5 ids, nothing else changes (956 theorems PROVEN before and after). `.reports/tsl/drt/pr.json`: 4 `tsirHash` values and the new blind spot, no count. `drt-mutation --check-fresh`: fresh.
- Probes: 52 of 52 hand-applied mutants killed by the two new test files. `external-reads.ts` (40): each binding source, each branch of a conditional and of `??`, cast, literal, `undefined`, option and reference types, an unresolved type, both recursion guards, the owner in a local's key, what a known and an unknown callee answer, returns of nested lambdas, stored operands, `extCall`, constants, the counter, a callback's answer, each place an entry is made. `adapters/effect.ts` (7): items of `Effect.all`, `succeed`/`fail`/`gen`, the port operation and its name, a library not its own. `extract.ts`: not attached. `verify.ts` (4): the attribution and each of its three id forms.
- Tree: fcb16aa7b132c7d89591f7699e72f40233a572d5 (before this entry); base 6a65e934d
- Baseline-only: yes. Flakes: none. Load 9 to 56.
- Deviations:
  1. `verify.ts` gives an entry whose id names a declaration to that declaration. By span alone the second instance of a generic lost its entry. The same line repairs `a:effect.sequential.<name>` and `a:realm.4.<name>`, which had that fault on `main`.
  2. The Effect values are beyond the letter of the Goal (function-typed inputs); see Instruction 2.
  3. `verify.ts` was first edited in the worktree a few minutes before its amendment landed on `main` (uncommitted; no active task held it).
  4. `port-operation-contract.test.ts` selected the port contracts as "every `external` assumption"; it now leaves the new ids out.
  5. T-TRK-47 waits on this task (`verify.ts`, `run.ts`; V10).
  6. estimate miss: the amendments added three `src` files, two of them in other packages (cli, drt).
- Open: T-P6-101 (filed): counted ids (`a:cast.<n>`, `a:nonNull.<n>`, number inputs) still go to the first of several declarations with one span; it also adds the sentence to EL-COMP-011 §5, which T-P6-94 holds. An entry can be recorded for a function that is in fact the program's own (one read out of an object literal's field): the analysis does not follow fields.
- Next: reviewer: look first for a way to call or run a given function that has no entry.

### 2026-12-23T07:42Z · wf135-rev-T-P6-91 · review → in-progress (changes requested)
- Findings:
  - [x] **F1 (soundness; the task's own gap is still open for a reassigned input).** A parameter or a `for...of` binding that the body also assigns gets no entry when the assigned value is known. `Scope.bindings` (`packages/front/src/external-reads.ts`) holds only initialisers and assigned values, and `sourcesOfName` falls back to `"unknown"` only for a name with no binding at all: one `f = () => 1` hides the value the caller gave. All of these are extracted with 0 entries:
    - `reParam = (f: () => number, c: boolean): number => { if (c) { f = () => 1 } return f() - f() }` (a `function` declaration too), and its caller `f => reParam(f, false)`
    - `reLoop`: `for (let g of fs) { if (c) { g = () => 1 } t = t + g() }`
    - `reSort`: `if (c) { by = (a, b) => a - b } return [...xs].sort(by)`
    - `orAssign = (f: Fn | undefined) => { f ??= () => 1; return f() }`
    - `reEffect`: `if (c) { e = Effect.succeed(1) } return Effect.map(e, (n) => n)`
    Reproduced end to end: `reParam f false = pure v → v = .int 0 ∨ v = .nan` is PROVEN, `kernelChecked`, by `ts-lean verify --project --proofs`, and lists only `a:realm.1` to `a:realm.8`; `viaFn` in the same project has its two entries.
    Fix: a name no `let` of the scope declares also has the source `"unknown"`, whatever is assigned to it. Tried here and reverted: `scopeOf` records the `let` ids and `sourcesOfName` returns `["unknown", ...values]` for any other name; every case above then has its entries and the two new test files stay green. Correct the doc comment of `Scope` with it ("A name it does not hold takes its value from elsewhere").
  - [x] **F2.** Add these shapes to the fixture and to `RELIES` (parameter, loop binding, library operand, `??=`, Effect value), and record the mutant that drops the new rule as killed.
- Checked, results on aa3107e25 (base 6a65e934d; not rebased, since the outcome is not *approve*):
  - `npx vitest run packages/front packages/drt` → exit 0, 231 files, 9924 passed; the two new files and `port-operation-contract.test.ts` → 66 passed
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-91`, `check-registries`, `check-links`, `check-ccr` → exit 0; tracker diff empty
  - not run: the `packages/cli` suite, the check-steps and the full check (the next review runs them)
- Mutations: 17 of 17 hand-applied mutants killed (`external-reads.ts` 12, `adapters/effect.ts` 2, `verify.ts` 2, `run.ts` 1).
- Probes: about 75 more shapes. Every other call or run of a given function that the front end extracts has its entry (default parameter, destructuring, tuple, map, `find`, swap, `try`, `switch`, generic identity, class field, spread call, nested `yield*`, `catch`/`result`/`option`/`sync`).
- Deviations 1 to 6 accepted: 1 is reproduced by the instance tests and its mutants; 2 is the same fault, since an Effect is a function of its services. The missing EL-COMP-011 §5 sentence (T-P6-101) is accepted.
- Baseline-only: not judged (no full check). Next: fix F1 and F2, then review.

### 2026-12-23T08:04Z · wf135-impl-T-P6-91 · in-progress → review
- Did:
  - **F1.** Only a name that a `let` of the declaration declares is known by its bindings; every other name (parameter, loop or catch binding) has the source `"unknown"`, whatever the body assigns to it (`Scope.lets`, `scopeOf`, `sourcesOfName`). The doc comment of `Scope` and the first row of the EL-COMP-013 §3 table say so. The assigned values are not listed next to `"unknown"`, as the finding proposed: no reader looks at the other sources once one is unknown.
  - **F2.** Fixture and `RELIES`: `viaReassigned`, `viaReassignedDeclaration`, `viaReassignedLoop`, `viaOrAssigned`, `viaReassignedSort`, `mapsReassigned`. Without an entry of their own: `callsReassigned` (the caller) and `knownLate` (a `let` with no initialiser, assigned known functions).
- End to end: `ts-lean verify --project --proofs` on the reviewer's `reParam`: `reParam f false = pure v → v = .int 0 ∨ v = .nan` is PROVEN, `kernelChecked`, and now lists `a:function-input.reParam.1` and `.2`.
- Mutations, 9 of 9 killed by `function-parameter-determinism.test.ts`:
  - the new rule dropped (unknown only when a name has no binding at all, the reviewed code) → the six new `RELIES` rows
  - the guard removed; the `let` test inverted → `viaFn` and others
  - every name unknown; `lets` never filled → `viaShadowed` and others
  - constants not exempt; a `let` recorded only with an initialiser → "nothing else has an entry"
  - initialiser not bound → `viaField` and others; assigned value not bound → `viaAssigned`
- Probes (thrown away), an entry in each: a reassigned default parameter, destructured parameter, `||=`, `f = f ?? g`, a copy after the assignment, `yield* e` after one. Refused as before: `for (g of fs)` and `[g] = fs` on a declared `let`, an assignment to an arrow callback's own parameter, an assignment from a closure.
- Acceptance and pre-review gate, on the tree rebased onto `main`:
  - `npx vitest run packages/front` → exit 0, 9407 passed; `packages/cli` → exit 0, 980 passed; `packages/drt` → exit 0, 523 passed
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0; no committed output changes
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-91`, `check-registries`, `check-links`, `check-ccr`, `drt-mutation --check-fresh` → exit 0
  - check-steps 71 (both), 72 to 76, 80-drt-pr, 86, 88, 89, 90 → exit 0
  - `pnpm check` → deferred to §9 step 5
- Tree: 8028b166a6fb0f4abb713c842944c8a8434170f0 (before this entry); base a139f4fb5dde9b32578b8f3e31c67d7750586077
- Baseline-only: not judged (no full check). Flakes: none. Load 8 to 17.
- Deviations: none new. The analysis ignores the order of statements, so `f = () => 1; return f()` on a parameter has an entry it does not need.
- Next: review.

### 2026-12-23T08:24Z · wf135-rev-T-P6-91 · review → in-progress (changes requested, tests only)
- F1 and F2 are fixed. The implementation has no known fault: this finding needs no change under `src/`.
- Findings:
  - [x] **F3 (test gap, soundness rule).** Seven hand-applied mutants of `packages/front/src/external-reads.ts` each drop an entry of a declaration the front end extracts, and `function-parameter-determinism.test.ts` stays green (43 passed). The first is the sibling of F1: a `let` given the function and then assigned a known one. §7 asks a test for a survivor. Add these shapes to the fixture and one row each to `RELIES` (each has exactly one entry today; `Fn`, `one`, `Effect` are the fixture's):

    | Mutant | Shape that kills it |
    | --- | --- |
    | `scopeOf`: only the last value kept (`else bindings.set(id, [value])`) | `(f: Fn, c: boolean): number => { let g = f; if (c) { g = () => 1 } return g() }` |
    | `assumeCast` answers `[]` | `(f: Fn \| undefined): number => { const g = f as Fn; return g() }` |
    | `call`: only the first source of the callee (`callee.slice(0, 1)`) | `(f: Fn, c: boolean): number => { const a = () => () => 1; const b = () => f; const h = c ? a : b; const g = h(); return g() }` |
    | `answered`: only the first `return` (`.slice(0, 1)`) | `pickLate = (f: Fn, c: boolean): Fn => { if (c) { return one } return f }` (no entry), and `(f: Fn): number => { const g = pickLate(f, false); return g() }` |
    | `sourcesOfName`: the key without `scope.owner` | `makeG = (f: Fn): Fn => { const g = f; return g }` (no entry), and `(f: Fn): number => { const g = makeG(f); return g() }` |
    | `answersUnbuilt`: `sources.every` for `sources.some` | `(e: Effect.Effect<number>, c: boolean) => { const k = c ? () => Effect.succeed(1) : () => e; return Effect.flatMap(Effect.succeed(1), k) }` |
    | `answersUnbuilt`: only the first `return` (`.slice(0, 1)` before `.some`) | `(e: Effect.Effect<number>, c: boolean) => Effect.flatMap(Effect.succeed(1), () => { if (c) { return Effect.succeed(1) } return e })` |

    Record each mutant as killed by its row. The names without an entry go to `RELIES_NOT`.
- Not blocking: `stored` without `flow.rest` survives and only adds an entry (`fs.push(f, f)`, none today); one row in `RELIES_NOT` would pin it. One key shared by all constants survives; I found no constant with an unknown source. `applied([e.arg], …, true)` at `yield*` and dropping the `appliedAs(arg.type) === "function"` filter for built-ins survive with no difference on any probe.
- Mutations: 45 hand-applied: 34 killed, 11 survived: the seven of F3 and the four above. The reviewed rule of F1 (`!scope.lets.has(ref)`), dropped, inverted to `[]`, or defeated by recording assigned names as `let`s, is killed.
- Probes: about 50 throwaway declarations; each extracted call or run of a given function has its entry (`for` initialiser and update, `??=` on a `let`, chained assignment, shadowing `let` and parameter, reassigned destructured parameters, `while`, `switch`, `try`, a callback's local, a returned closure). A `let` of known functions has none.
- End to end: `ts-lean verify --project --proofs` on `reParam`, `viaFn` and a `let` reassigned after `f` → exit 0; three theorems PROVEN, `kernelChecked`, each listing its two `a:function-input.<name>.<n>`.
- Checked on 946b021bc (`main` at a139f4fb5, already its base):
  - `npx vitest run packages/front packages/cli packages/drt packages/tsir` with the train-bounce files → exit 0, 322 files, 13080 passed
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-91`, `check-registries`, `check-links`, `check-ccr`, `drt-mutation --check-fresh` → exit 0; tracker diff empty
  - not run: the check-steps and the full check
- Deviations accepted: `"unknown"` alone is enough, since every reader tests `includes("unknown")`; the entry of `f = () => 1; return f()` is one too many, never one too few.
- Baseline-only: not judged (no full check). Flakes: none. Load 10 to 19.
- Next: the implementer adds the rows of F3; the next review checks them and runs the pre-merge gate.

### 2026-12-23T08:35Z · wf135-impl-T-P6-91 · in-progress → review
- Did: **F3**, tests only; nothing under `src/` changes. Seven new rows of `RELIES`, one entry each: `viaReplaced`, `viaCast`, `viaEitherMaker`, `viaPickedLate`, `viaSameLocal`, `eitherCallbackGiven`, `callbackGivenLate`. New in `RELIES_NOT`: `pickLate`, `makeG`, and `storesTwo` (`fs.push(f, f)`, the finding that was not blocking).
- Mutations of `external-reads.ts`, 8 of 8 killed by `function-parameter-determinism.test.ts` (exit 1 each). Each of the first seven fails its own row and "nothing else has an entry", and no other test:
  - `scopeOf` keeps only the last value → `viaReplaced`
  - `assumeCast` answers `[]` → `viaCast`
  - `call` follows only the first source of the callee → `viaEitherMaker`
  - `answered` reads only the first `return` → `viaPickedLate`
  - `sourcesOfName`: the key without `scope.owner` → `viaSameLocal`
  - `answersUnbuilt`: `sources.every` for `sources.some` → `eitherCallbackGiven`
  - `answersUnbuilt` reads only the first `return` → `callbackGivenLate`
  - `stored` without `flow.rest` → "nothing else has an entry" (`storesTwo`)
- Acceptance and pre-review gate:
  - `npx vitest run packages/front/test/function-parameter-determinism.test.ts` → exit 0, 50 passed
  - `npx vitest run packages/front` → exit 0, 201 files, 9414 passed
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-91`, `check-registries`, `check-links`, `check-ccr`, `drt-mutation --check-fresh` → exit 0
  - not run again: the `packages/cli` and `packages/drt` suites and the check-steps. This change is one front test and its fixture, which none of them reads; their results in the entry of 08:04Z stand for the unchanged source
  - `pnpm check` → deferred to §9 step 5
- Tree: ac31f669a22c7aa9524192b71f98200080e8de06 (before this entry); base a139f4fb5dde9b32578b8f3e31c67d7750586077 (`main`)
- Baseline-only: not judged (no full check). Flakes: none. Load 12 to 18.
- Deviations: none new.
- Next: review.

### 2026-12-23T08:55Z · wf135-rev-T-P6-91 · review → review, verdict: approved (train)
- F3 is fixed. The diff since the last review is the fixture, its test and this file; nothing under `src/` changed. Tracker diff empty; every path inside `touches` on `main`.
- Acceptance and pre-merge gate, on 944114756 (`main` at a139f4fb5 is its base, so no rebase was needed):
  - `function-parameter-determinism`, `function-input-register`, `port-operation-contract` tests → exit 0, 79 passed. The second is the evidence that a theorem about `viaFn` lists its two entries; the end-to-end run with real Lean proofs is the last review's, on the same source
  - `npx vitest run packages/front packages/cli packages/drt packages/tsir` with the train-bounce files → exit 0, 322 files, 13087 passed
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-91`, `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh` → exit 0
  - check-steps 10, 12, 14, 53, 67, 70, both 71, 72 to 76, 79, 80-drt-pr, 82, 83, 85, 86, 88, 89, 90 → exit 0
  - `pnpm check` → not run; the merge train's (§9.1)
- Regenerated artifacts (R4: goldens, Lean corpus, digest with a real `ts-lean verify --gate`): unchanged by the rerun. Claims part against `main`: `register` gains the 5 explained `a:function-input` ids, nothing else.
- Mutations: 20 hand-applied, 18 killed. The seven of F3 each fail their own row and "nothing else has an entry"; `stored` without `flow.rest` fails the latter; 8 of 10 further ones of `external-reads.ts` and `adapters/effect.ts` and 2 of 2 of the fixture are killed. Survivors: only the LAST source of a callee (`call`), and only the LAST `return` (`answersUnbuilt`), the mirrors of two F3 mutants. Not blocking: the reviewed code is right, the choice of source is pinned by the rows of F3, and swapping the branches of `viaEitherMaker` and `callbackGivenLate` in one more row each would kill them.
- Probes: about 35 throwaway declarations. The 8 that are extracted (`Effect.sync`, `Array.from`, `Map#get`, a record field, a lambda in `reduce`, a maker of a maker, a choice of makers, an async function) have one entry each. The others are refused: `Effect.match`, `forEach`, `try`, `suspend`, `catchTags`, `pipe` and `Effect.all` of a record `TSL-E401`; a parameter handed to `map` or `reduce` `TSL-E309`.
- Deviation accepted: the suites and check-steps the implementer did not repeat are run above.
- Baseline-only: not judged (no full check). Flakes: none. Load 5 to 17.
- train: ready

### 2026-12-23T10:10Z · wf135-train-1 · review → done (merge train, §9.1)
- full gate: train wf135-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; vitest 644 of 645 files, 18080 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (baseline-only: yes). It skips check-step 68 and the Stryker-starting test files (§14).
- Train: T-P6-94, then T-P6-91, stacked on `main` 1271a55a7 (after train wf134-train-1: T-P6-92, T-P6-90). The gate ran on the top of the stack, dc86afbb2; `main` had not moved when it ended. Only the handoff commits follow it.
- Append-only conflict resolved by the train in 761920cb7 (`spec/README.md`, `fixtures/README.md`, against T-P6-94 and T-P6-90): all entries kept; CCR-EL-371 takes revision 1.376. check-registries, check-links, check-ccr → exit 0. The reviewed head was 46bee7b25.
- R4 on the top of the stack: TSIR goldens, Lean corpus and digest (`ts-lean verify --gate`, verdict pass) regenerated byte-identical; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. Nothing to commit.
