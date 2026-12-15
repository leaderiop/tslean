---
id: T-P6-09
title: "Class members beyond readonly fields and methods: constructors, accessors and field initialisers lower into the record+methods model"
phase: P6
lane: front
status: done
owner: wf77-impl-T-P6-09
claimed_at: 2026-12-14T23:49:44Z
size: L
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/fixtures/class-member-kinds/**"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/class-member-kinds.test.ts"
  - "packages/translate/test/fixtures/class-member-kinds/**"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/types.ts"
  - "packages/front/test/class-type-positions.test.ts"
  - "packages/front/test/fixtures/class-type-positions/shapes.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/front/test/fixtures/types/input.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/translate/test/module-statements.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
ccr: null
---

# T-P6-09 — Class members beyond readonly fields and methods: constructors, accessors and field initialisers lower into the record+methods model

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#9** — `TSL-E121` *class <name> member is neither a readonly field nor a method*: 13 declarations in 2 libraries (luxon 12, zod 1) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A class with a constructor whose body assigns its fields (once each, from its parameters and pure expressions), `get` accessors that compute from fields, and `static` methods lowers to the record+methods model: the constructor becomes a function returning the record, an accessor a function of the record, a static method a module function.

## Why

`lowerClass` stops at the first member that is neither a `readonly` field without initialiser nor a method; a constructor is such a member, so almost every real class is refused here (luxon's `DateTime`, `Duration`, `Interval`, `Locale`, the formatters). It is the ninth construct gap, and the one that gates T-P6-06's `super(...)` constructors.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `t:src/datetime.js#DateTime`: Class is outside the v0 record+methods shape: class DateTime member is neither a readonly field nor a method
- `zod@ca42965` `t:src/types.ts#Class`: Class is outside the v0 record+methods shape: class Class member is neither a readonly field nor a method

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/front/src/lower/module.ts` `lowerClass`
- the ownership rules for `this` (TSL-E311) and module state (EL-COMP-005 §2.1)
- [ADR-EL-012](../../../../spec/decisions/012-tier1-ownership.md)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- the member kinds above, lowered, with tests
- the E121 message names the member kind it refuses (`constructor`, `get accessor`, `set accessor`, `static block`, `index signature`, `mutable field`) so the census splits the group

## Instructions

1. First make the refusal name the member kind and regenerate the census: record in the handoff how the 13 split, and admit kinds in that order.
2. Constructor: lower `new C(args)` to the constructor function; the body must assign every field exactly once before any read of `this` and must not let `this` escape; otherwise refuse, located.
3. `get` accessor: a function of the record (TSL-E310 if a record member is read through it where the model needs a plain field). `set` accessors and `static` blocks stay refused, located, unless measured cheap.
4. Field initialisers (`x = 0`, `readonly y = f()`): part of the constructor's assignments.
5. DRT on a class with a constructor, a getter and a static method.

## Acceptance criteria

- [x] tests for each admitted kind and each refused one — `pnpm vitest run packages/front/test/<the class-member test>` → exit 0
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- A non-readonly field the methods write is mutation of `this`: TSL-E311 rules apply; do not admit it by copying.
- Private `#fields` change `in`/brand checks; refuse them unless modelled.

## Out of scope

- Heritage (T-P6-06)
- Class type positions (T-P6-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/class-member-kinds.test.ts`, `packages/front/test/fixtures/class-member-kinds/**`, `packages/front/test/lower-module.test.ts`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/class-member-kinds.test.ts`, `packages/translate/test/fixtures/class-member-kinds/**`

### 2026-12-15T01:06Z · wf77-impl-T-P6-09 · in-progress → review
- Did: claimed from main (79a07a6c7, plan(claim)), branch `tsl/T-P6-09-class-member-kinds`, worktree `../tsl-T-P6-09`.
  - `packages/front/src/types.ts` `recordClassShape`: admits `get` accessors (functions `Class.key` over `self`, inherited ones like methods), `static` methods (module functions `Class.key`, own only), the constructor (`ctor`) and `readonly` fields with an initialiser (`RecordClassField.initializer`); `derived` marks an `extends` of a program class. Every other member is refused TSL-E121 naming its kind: `member is a set accessor` / `a static get accessor` / `a static block` / `an index signature` / `a static field` / `an auto-accessor field` / `a mutable field (<key>)` / `a constructor with overload signatures` / `a constructor with a parameter property` / `a constructor of a derived class`; a static method whose id would collide with an instance member's or the constructor's is refused. Fields are judged by their modifier list (the old `getText().startsWith("readonly")` test refused `public|private|protected|override readonly`), and a field's `?` is read from the native `postfixToken` (the old `questionToken` read was always undefined). `RecordClassMembers.getters` added.
  - `packages/front/src/lower/module.ts` `lowerClass`: methods and accessors lowered with the class receiver (`this` = `self`), statics with the static receiver (`this` refused TSL-E211); `lowerClassConstructor` builds `Class.constructor` (field initialisers in declaration order, then the body; each top-level `this.<field> = <value>` becomes a `let`; returns the `object` of the record). Refused alone, located, TSL-E121: `this` anywhere else (initialiser, value, branch, closure), `return`, a field assigned twice (an initialiser counts) or not at all, an assignment of a non-field, an optional or `declare` field, and, where class fields are not known to be defined (`useDefineForClassFields` false, or neither it nor a target ≥ ES2022 set), definitions out of declaration order. No constructor function for a derived class or a class with an uninitialised field and no constructor. `lowerFunctionLike` takes `FunctionHooks` (body, result) for it.
  - `packages/front/src/lower/expr.ts`: `lowerThis` (the receiver must be the nearest `this`-binding container, arrows transparent); `lowerAccessorRead` (`this.key` and a fresh instance, `new C(…).key` or a `const` bound to `new C(…)`, call `C.key`; any other read through a value of the class type is TSL-E310: it may be a literal's own field or a subclass override); `lowerClassConstruction` (`new C(…)` → `C.constructor`; TSL-E205 for a derived class, no constructor function, a rest parameter, or an instance type that is not the record here: an imported class until T-P6-47); `lowerStaticMethodCall` (`C.m(…)` through the class's own name → `D.m` of the declaring class; TSL-E214 for a rest parameter).
  - `packages/cli/src/corpus.ts`: `manifest.typeSpans` also holds an admitted class's `t:` outcome (status `extracted`). Without it the census and `verify` disagreed on zod (census 20/288, verify 19/287, H-15 agreement check, census exit 1) once zod's `Class` was admitted; regression test in `packages/cli/test/verify.test.ts`.
  - Tests: `packages/front/test/class-member-kinds.test.ts` (36) over `fixtures/class-member-kinds/{admitted,refusals}.ts` and `no-define/`; `packages/translate/test/class-member-kinds.test.ts` (emitted + real Lean `#guard`s against fresh Node: 16 rows, 2 throws); `packages/cli/test/drt-class-member-kinds.test.ts` (Instruction 5: DRT on Rect/Defaults/Positive, a constructor, a field initialiser, getters and a static method). Both new spawning files added to `SPAWNING_TESTS` (membership only, §8). Existing expectations updated: `class-type-positions` (Counter detail, WithGetter now admitted, `Point.sum` reads `this`), `class-heritage` (Counter2 detail), `translate/module-statements` (K6/B7: the class is admitted, `Class.constructor` refused), `fixtures/types/input.ts` (`WithHeritage` made mutable so the TSL-E107 test keeps a refused class), `lower-panic` (sweep fixture `class-member-kinds`; SWEEP pairs updated as the test reported).
- Acceptance:
  - `pnpm vitest run packages/front/test/class-member-kinds.test.ts` → exit 0, 36 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0; then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. Before → after: the E121 member group (13 when filed: luxon 12, zod 1) is 3 on current main, all zod (luxon is a refused control since D-13): `member must be a readonly field declaration or a method` 2 → 0 and `member is neither a readonly field nor a method` 1 → 0; split: `member is a mutable field` 0 → 2 (zod, e.g. `ParseStatus`), and the 1 constructor (zod `abstract class Class { constructor(..._: any[]) {} }`) is now admitted: `t:…#Class` extracted, its `Class.constructor` refused TSL-E100 (`any` rest). Other groups that moved: TSL-E107 `class <name>` 44 → 43 (`Class`), TSL-E100 `explicit any` 8 → 9 (`Class.constructor`). Per library: zod 302 → 303 declarations, extracted 5 → 6, refused 254 → 254, type-only 28 → 28; std-semver and tempo unchanged. TSL-C3 (H-15) 65/524 (12.40 %) → 66/525 (12.57 %); verify agrees on all 3 scored libraries.
  - check-step 88 (`88-census-generality-fresh`) → exit 0 (57 s), on the final source tree.
  - `pnpm check` exits 0: deferred to §9 step 5 (the reviewer's run).
- Gates (§7 pre-review gate, one at a time, all on fe9a772c2 or later, source unchanged after it): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (707 valid; stale-tracker warning, by design on a branch); check-steps 10, 12, 13, 14, 70, 71-census-freshness, 71-tsir-determinism, 72 (52 goldens byte-identical), 74 (148 corpus files byte-identical), 77, 82, 85, 88 → exit 0 each; `npx vitest run tests/vitest-projects.test.ts packages/cli/test/drt-class-member-kinds.test.ts packages/translate/test/class-member-kinds.test.ts` → 10 passed; whole suites: `npx vitest run packages/front` → 151 files after the fixes (first run: 2 files failed, `types.test.ts` and `lower-panic.test.ts`, both fixed above; then `lower-panic.test.ts` + `types.test.ts` → 365 passed), `npx vitest run packages/translate` → 179/180 then `module-statements.test.ts` fixed → 8 passed, `npx vitest run packages/cli` → 34 files, 885 passed.
- Tree: 911a3139230be53f7d43e3ef92f9fa7bb5da318f (HEAD 387e697dc before this entry); base 79a07a6c7 (main has since moved by plan commits only, none in these paths).
- Baseline-only: yes for the exhaustive panic shards (below); no other failure.
- Probes: own mutations (`.tmp/mutate.py` in the worktree, each guard removed or inverted, run against class-member-kinds + class-type-positions + class-heritage): 33 run, 33 killed (M1–M18, M20–M31, M34–M36), each by a named test of `class-member-kinds.test.ts` (M3 also `class-heritage` Counter2). M18 and M35 survived the first round; `viaParameter` and `InitDerived` were added and both are killed. Equivalent, not run: M19 (dropping the `static` modifier test in `lowerStaticMethodCall`: a call through the class's name to an instance method is ill-typed, TS2339) and M33 (accepting a compound `this.f op= v` as an assignment: under strict TS a compound needs a prior definition, which the twice-assigned refusal already catches). `corpus.ts` mutation (typeSpans back to `typeOnly` only) killed by the new `verify.test.ts` case. Translation probe: `rectArea(-3,4)`=12, `defaultsCount()`=4, `positiveDoubled(3)`=6, `squareSide(5)`=10, `rectKind(5)`="rect", `rectPerimeter(2,3)`=13 in real Lean and in Node. Exhaustive panic sweep (`PANIC_STATIC=0 PANIC_SAMPLES=100000 PANIC_FIXTURES=panic,panic-packages`, sharded, for the queries the new code reads): canonicalSymbol 57 s, primaryDeclaration 51 s, parentOf 185 s pass; symbolAt (351 s) and sourceFileOf (130 s) each fail one test, `panic-packages/rest: queries outside the list` (12 and 8 declarations, at the pre-existing reads `types.ts` collectTypeDecls `symbolAt` and `types.ts:501` `sourceFileOf`). The same two shards on a detached `main` worktree (2732c4162) fail with the identical sets (symbolAt 410 s, sourceFileOf 260 s): baseline, not this change. Load 13–16 during the branch shards, 18–47 during the baseline ones.
- Regenerated artifacts: `.reports/tsl/census/generality/{census.json,report.md}` changed (above); TSIR goldens, Lean corpus and the corpus digest unchanged (steps 72, 74, 77 exit 0), so no digest claims diff.
- Flakes: none.
- Evidence: `.reports/tsl/census/generality/census.json`, `report.md`; commits c8273fcfa, 972ff59bc, fe9a772c2, 2c62be2d9, 387e697dc.
- Deviations:
  1. Touches amended (§6.3; no overlap with any claimed/in-progress/review task): `packages/front/src/types.ts` (the shape predicate lives there, not in `lowerClass`); `packages/front/test/class-type-positions.test.ts`, `packages/front/test/fixtures/class-type-positions/shapes.ts`, `packages/front/test/class-heritage.test.ts`, `packages/translate/test/module-statements.test.ts`, `packages/front/test/fixtures/types/input.ts`, `packages/front/test/lower-panic.test.ts` (existing expectations the renamed refusal and the admitted kinds move); `packages/cli/test/drt-class-member-kinds.test.ts` (Instruction 5's DRT must be under packages/cli, check-step 82 rule (c)); `packages/cli/src/corpus.ts` + `packages/cli/test/verify.test.ts` (the H-15 census/verify agreement the admission exposed). `vitest.config.ts`: `SPAWNING_TESTS` membership only (§8, not a touch). Reviewer to accept.
  2. Instruction 1 ("first name the kind, regenerate, record the split, then admit"): naming and admission landed in one series and the split is recorded from the regenerated census; on current main the group is 3 declarations, not 13 (luxon is a control), and only one of them (zod `Class`) is a kind this task admits.
  3. `this` in an instance member is `self` (needed for accessors that compute from fields, the Goal); a method call through a value or through `this` stays refused (dispatch, as T-P6-06). An accessor read through a value of the class type is TSL-E310 (Instruction 3), except `this.key` and a fresh instance.
  4. Set accessors, static blocks, static fields, index signatures and parameter properties stay refused, located (Instruction 3: not measured cheap; the census has none of them in a scored library).
  5. Derived classes: a constructor of a derived class refuses the class (TSL-E121, `super` not modelled), and `new` of a derived class is TSL-E205: T-P6-06 Instruction 4's "absent or forwarding constructor" stays as it was for error classes.
  6. The constructor's own refusals use TSL-E121 at the offending node and refuse only `Class.constructor` (the class's record and other members stand; callers are TSL-E217).
  7. `new` of a class imported from another module is TSL-E205 until T-P6-47 maps an imported class type to its record.
- Open: none filed. Risk noticed: the manual exhaustive panic gate already fails on `main` for `panic-packages/rest` under `symbolAt` and `sourceFileOf` (outside this task; worth a P2/CHK task if the owner wants that gate green).
- Next: reviewer: train (no §7 exception: no `scripts/**`, `package.json`, lockfile, lakefile, toolchain or `schema.ts`; the vitest config change is `SPAWNING_TESTS` membership). Re-run the census generator after rebasing (R4) and expect the numbers above unless main changed the front end.

### 2026-12-15T02:25Z · wf77-rev-T-P6-09 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P6-09-class-member-kinds` at 577863fac (base 79a07a6c7; main 2732c4162 moved by plan/scripts/mutation-runner commits only, none in this task's packages). Train named by the wave (§9.1); not a solo exception (no §7 (a)/(b) path; `vitest.config.ts` is `SPAWNING_TESTS` membership only).
- Step 1: diff vs Deliverables / Out of scope / Pitfalls / §7: in scope; touches amendments accepted (each path justified, no overlap); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 2-7 accepted (reproduced: census group 3 decls on main, D-13 luxon control; mutable fields stay TSL-E121 per Pitfall 1; private members stay refused per Pitfall 2).
- Step 2 (re-run): `npx vitest run packages/front/test/class-member-kinds.test.ts packages/translate/test/class-member-kinds.test.ts packages/front/test/class-type-positions.test.ts packages/front/test/class-heritage.test.ts tests/vitest-projects.test.ts` → 5 files, 91 passed; `node scripts/tsl-census.mjs --corpus generality` → exit 0, tree unchanged (byte-identical census.json/report.md, TSL-C3 66/525 = 12.57 %); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- Step 3 (independent mutations, each run against class-member-kinds + class-type-positions + class-heritage, R13 against cli verify.test.ts): 24 run, 22 killed (R1 accessor ownAccessor=true, R2 const-only fresh binding, R3/R4 this-container, R5 twice, R6 missing, R7 return, R8/R21 define order, R9 optional, R10 declare, R11 overloads, R12 parameter property, R13 corpus typeSpans `t:` filter, R14 imported record check, R16 initialiser `this`, R17 static/auto-accessor phrase, R18/R19 rest refusals, R20 derived `new`, R22 static/instance clash, R23 non-field assignment), **2 survived: R15, R24** (below).
- Probes (throwaway extraction + real-Lean DRT, files removed): sound refusals for `===` (E303), Set/includes/indexOf (E304), Map key (E113), `instanceof` (E213), `in` (E201), destructuring a getter (E214), element access of a getter (E214), getter through a structural parameter (translator E512), constructor default parameter (E230), static method of a refused class (E217). No divergence on shadowed field locals (`const w` after `this.w = a`), a local named `self` in a getter, initialiser + throwing constructor, static calls, accessors of fresh instances.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (707 valid; stale-tracker warning, branch); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 72-tsir-goldens` → passed; `--step 74-corpus-lean` → passed.
- Step 5: not run (changes requested). baseline-only: n/a.
- Findings (checklist):
  - [ ] **F1 (survivor R24, inherited get accessors untested).** In `packages/front/src/types.ts` `recordClassShape`, replacing `base.getters.filter((getter) => !own.has(getter.key))` with `base.getters.filter((getter) => false)` keeps every test green. The handoff claims inherited accessors ("inherited ones like methods") and they work (probe: `class B { readonly a!: number; get dbl() {…}; get tri() {…} }`, `class D extends B { readonly b!: number; override get tri() {…}; sum() { return this.dbl + this.tri } }` → `D.dbl` extracted over D's `self` with B's body, `D.tri` D's own), but no test pins it. Add a test (class-member-kinds fixture): a derived class's outcomes hold the inherited `D.key` (self = D's record) and its own override, and `this.key` in a D member calls `D.key`; record the mutation and its killing test.
  - [ ] **F2 (survivor R15).** In `packages/front/src/lower/expr.ts` `lowerStaticMethodCall`, dropping `|| !ctx.sourceFiles.includes(ownerFile)` keeps every test green. Add a killing test (a static method whose declaring class is outside the program's source files, reached through a program class's name), or record in the handoff why it is equivalent on every reachable input.
  - [ ] **F3 (newly reachable DRT failure: record and file).** Before T-P6-09 no instance of a program class could be built; now an exported function returning one is extracted and translated, and the DRT reports a confirmed divergence. Reproduced: `export class Init { readonly a = k * 2; readonly b: string; readonly c = "x"; constructor(b: string) { …; this.b = b + "!" } }`, `export function initRecord(b: string): Init { return new Init(b) }` → `runDrt` seed 7, 50 cases: 28 divergences, kind `shape`, "$: an instance of Init (the model has plain values only)" (Node `{a:6,b:"!",c:"x"}` = Lean's record, but the value is an instance). Also (pre-existing since T-P6-05 for methods, extended here to `C.constructor`, getters and statics): every exported class member is a DRT function Node cannot call (`harness` 50/50 for `S.plus`, `Calc.of`, `Calc.constructor`, `Init.all`), so `ts-lean drt` fails on any program with an admitted class; the task's DRT test filters by name. Record both under Open with the reproduction and file a follow-up task (§6.5; a decision on comparing an admitted record-class instance by its record, and on how the DRT runs or skips class members), or fix within touches if cheap.

### 2026-12-15T02:35Z · wf77-impl-T-P6-09 · in-progress → review (F1–F3 addressed)
- Did:
  - **F1** (R24): new fixture `packages/front/test/fixtures/class-member-kinds/inherited.ts` (`Doubler { a; get dbl; get tri }`, `Tripler extends Doubler { b = 10; override get tri; sum() { return this.dbl + this.tri } }`), added to the fixture's `tsconfig.json` `files`; test `class-member-kinds.test.ts` › "a derived class inherits its base's get accessors like its methods": `Tripler.dbl` and `Tripler.tri` extracted with `self: Tripler`, `Tripler.dbl`'s body is `Doubler.dbl`'s with the receiver type renamed (reads `a`), `Tripler.tri` reads `b` (own override), and `Tripler.sum` calls exactly `v:…#Tripler.dbl`, `v:…#Tripler.tri`.
  - **F2** (R15): killing input found (not equivalent): a program class `Sub extends Base`, `Base` a package class (`node_modules/tsl-base/index.d.ts`, `export declare class Base { static twice(n: number): number }`), and `Sub.twice(n)`. With the guard the call is not a program static call and lowers as the package external (`extCall x:tsl-base/…`), `viaSub` extracted; without it the callee is `v:node_modules/tsl-base/index.d.ts#Base.twice` and `viaSub` is refused TSL-E217. Test `class-member-kinds.test.ts` › "a static call whose method is declared outside the program is not a program function" (temporary project, package under a gitignored `node_modules`, removed after). Probed alongside (no test needed, sound): a base declared in an in-program `.d.ts` or as `declare class` gives TSL-E217 on the caller, with or without the guard.
  - **F3**: filed **T-P6-49** on main (bbe3c2f02, plan(tasks), under the lock; `check-plan --check-trackers` → exit 0): the DRT over admitted record classes, both problems with the reviewer's reproduction (not re-run here). Not fixed in this task: the fix is in `packages/drt/src/{compare,run}.ts` (outside touches) and changes what the DRT compares (a decision, ADR-EL-014), so not cheap. `packages/cli/test/drt-class-member-kinds.test.ts` comment now says why the corpus is filtered by name, until T-P6-49.
- Acceptance: unchanged from the previous entry; `npx vitest run packages/front/test/class-member-kinds.test.ts` → 38 passed (36 + 2). `pnpm check` exits 0: deferred to §9 step 5.
- Gates: `npx vitest run packages/front` → 151 files, 8455 passed (363 s, load 6–10; includes `lower-panic.test.ts` over the grown fixture); `npx vitest run packages/translate/test/class-member-kinds.test.ts packages/cli/test/drt-class-member-kinds.test.ts tests/vitest-projects.test.ts` → 3 files, 10 passed; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 707 valid (stale-tracker warning, branch). No source change in this round (only tests, a fixture and a test comment), so no check-step input changed (census, TSIR goldens, corpus unchanged).
- Mutations (this round): R24 `base.getters.filter((getter) => false)` → killed by "a derived class inherits its base's get accessors…"; `base.getters.filter((getter) => true)` (overrides not excluded) → killed (10+ tests of the file); R15 drop `|| !ctx.sourceFiles.includes(ownerFile)` in `lowerStaticMethodCall` → killed by "a static call whose method is declared outside the program…". Each applied, run, and the source restored (`git diff -- packages/front/src` empty).
- Tree: worktree changes on 56756cae3 (commit below). Baseline-only: n/a (no full run).
- Flakes: none.
- Deviations: none new; no touches change (`fixtures/class-member-kinds/**` covers `inherited.ts` and `tsconfig.json`).
- Open: T-P6-49 (F3, filed). The external id of a package static reached through a subclass is `x:tsl-base/tsl-base#twice` (no class qualifier): pre-existing external naming, unchanged here, noted for T-P6-49's reviewer only as context.
- Next: reviewer: re-run the two new tests and their mutations; train.

### 2026-12-15T02:55Z · wf77-rev-T-P6-09 · review (approved (train))
- Reviewed: re-review after F1–F3, branch `tsl/T-P6-09-class-member-kinds` rebased onto main f7867c7f6 (clean; main had moved by T-P2-148 front test-only files, T-P2-154 scripts/mutation files and plan commits, none in this task's touches; HEAD 712cb5c7e before this entry). Train named by the wave (§9.1); not a solo exception (no §7 (a)/(b) path; `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only, re-checked after the rebase).
- Step 1: the round's diff (56756cae3..2a45e3b0a) is tests, a fixture (`inherited.ts`, inside `fixtures/class-member-kinds/**`), the fixture tsconfig and a test comment; no source change. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; every changed path is in touches. F3: T-P6-49 exists on main (bbe3c2f02, `depends_on: [T-P6-09]`, critical-path, both problems with the reproduction): accepted as the follow-up; not fixing it here is accepted (packages/drt/src is outside touches and the comparison contract is ADR-EL-014's).
- Step 2: `npx vitest run packages/front/test/class-member-kinds.test.ts` → 38 passed; `node scripts/tsl-census.mjs --corpus generality` → exit 0, tree byte-identical; `--check` → exit 0.
- Step 3 (finding mutations, mine, source restored after each): R24 `base.getters.filter((getter) => false)` → killed by "Tripler.dbl is the base's accessor over Tripler's record…"; R15 drop `|| !ctx.sourceFiles.includes(ownerFile)` in `lowerStaticMethodCall` → killed by "`Sub.twice(n)`, `twice` inherited from a package class…". Extra probe: `inherited: true` → `false` for inherited getters survives (class-member-kinds + class-heritage + class-type-positions, 84 passed): equivalent, `RecordClassMember.inherited` is never read in packages/front/src (pre-existing field, set only).
- Step 4 + step 5 pre-merge gate (rebased tree, R4 applied): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (710 valid; stale-tracker warning, branch); R4: `node scripts/tsl-census.mjs --corpus generality` → exit 0, no change (no regeneration commit needed); `npx vitest run packages/front` → 152 files, 8515 passed; `npx vitest run packages/translate` → 180 files, 3207 passed; `npx vitest run packages/cli` → 34 files, 885 passed; `npx vitest run tests/vitest-projects.test.ts` → 7 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → passed for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens (52 byte-identical), 73-assumptions, 74-corpus-lean (148 byte-identical), 77-regeneration, 82-lean-seam, 85-extract-callers, 88-census-generality-fresh. Load 9.5–15.7 throughout.
- Full gate: not run (train; §9.1 runs it). baseline-only: n/a here.
- Nits (no bounce): `fixtures/README.md` has no provenance row for `packages/front/test/fixtures/class-member-kinds/**` (§8; outside touches, and the sibling class fixtures of T-P6-05/T-P6-06 have none either); `RecordClassMember.inherited` is dead data.
- Verdict: approved (train)
train: ready

### 2026-12-15T13:05Z · wf77-train-3 · review → done
- full gate: train wf77-train-3, `pnpm check` on the stack top 5da9bc6a2 (T-P6-09 alone, on main 573098b9b) → exit 0, "run-check: all steps passed"; vitest 3 failed | 16575 passed (16578), the 3 failures being the known baseline KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` (INV-QD-018) only: baseline-only. Load 9.8 at start, up to 40.6 (1-min) during the run.
- R4 on the stack top: `node scripts/tsl-census.mjs --corpus generality` → exit 0, byte-identical (no regeneration commit). The task lists no TSIR golden, Lean corpus or digest.
- Main moved during the gate by ec02bf6cc (plan commit, `.plan/phases/P6-generality/tasks/T-P6-51-generality-proofs-gate.md` only; no package this train touches): per §9 step 3, re-ran only what it can affect, `node scripts/check-plan.mjs` on the rebased branch (below). The branch was rebased onto ec02bf6cc cleanly; its tree differs from the gated stack top by that one plan file only.
- Ticks the "`pnpm check` exits 0" acceptance line. Status done.
