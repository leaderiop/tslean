---
id: T-P6-06
title: "Class heritage: a class that extends a program class, and a class that extends `Error`, lower to records with the inherited members"
phase: P6
lane: front
status: done
owner: wf77-impl-T-P6-06
claimed_at: 2026-12-14T21:27:47Z
size: L
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/front/test/fixtures/class-heritage/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/class-heritage.test.ts"
  - "packages/translate/test/fixtures/class-heritage/**"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/lower/expr.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/error-throws.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
  - "packages/front/test/fixtures/class-type-positions/input.ts"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-007, ADR-EL-012]
evidence: []
ccr: null
---

# T-P6-06 — Class heritage: a class that extends a program class, and a class that extends `Error`, lower to records with the inherited members

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#4** — `TSL-E121` *class <name> has heritage*: 50 declarations in 2 libraries (luxon 12, zod 38) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A class whose only heritage is `extends B`, with `B` a program class the lowering admits or the built-in `Error` (and its standard subclasses), lowers to one record holding its own and its ancestors' fields and to functions for its own and inherited methods; dynamic dispatch on an overridden method is modelled or refused, located.

## Why

The fourth construct gap (50 declarations). The common shapes across both libraries are error hierarchies (`class XError extends Error`, luxon's eight `errors.js` classes) and class hierarchies of a library's core types (zod's `ZodType` subclasses). The current rule refuses any heritage clause outright (`lowerClass`, `packages/front/src/lower/module.ts`).

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `t:src/errors.js#ConflictingSpecificationError`: Class is outside the v0 record+methods shape: class ConflictingSpecificationError has heritage — v0 supports only standalone record classes
- `zod@ca42965` `t:src/ZodError.ts#ZodError`: Class is outside the v0 record+methods shape: class ZodError has heritage — v0 supports only standalone record classes

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/front/src/lower/module.ts` `lowerClass`
- the thrown-type model (`refineThrowEffects`, EL-COMP-009 §7.3: a thrown `Error` subclass must have a `tsl-value/0` form)
- [ADR-EL-007](../../../../spec/decisions/007-jsresult-carrier.md)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- lowering of `extends` for program classes and for `Error` (and `TypeError`, `RangeError`) with tests
- a registered refusal for every other heritage (`implements` only is not heritage that changes runtime and should be admitted; `extends` of an expression, a generic base, a mixin stays refused)

## Instructions

1. Admit `implements` clauses alone (they change no runtime behaviour); keep refusing `extends <expression>`.
2. For `extends B` with `B` an admitted program class: the record is B's fields then the subclass's; a method not overridden is B's function applied to the subclass's record; an overridden method called through a B-typed value needs dispatch — model it by the record's tag (a variant per concrete class) or refuse the call located; decide in the handoff with evidence.
3. For `extends Error`: model `message` and `name` (the `Error` constructor semantics, ECMA-262 §20.5.1), the `tsl-value/0` encoding of the instance for the throw channel, and `instanceof` of the hierarchy if the thrown-type model needs it.
4. Constructors with `super(...)` are T-P6-09's member kinds; this task depends on how T-P6-09 lands — if T-P6-09 is not done, admit only classes whose constructor is absent or only forwards to `super`.
5. DRT against Node for each admitted shape.

## Acceptance criteria

- [x] tests for each admitted heritage shape and each refused one — `pnpm vitest run packages/front/test/<the heritage test>` → exit 0
- [x] a thrown subclass of `Error` round-trips the throw channel against Node (DRT)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- A subclass's methods see `this` typed as the subclass: the ownership rules for `this` (TSL-E311) apply to inherited methods too.
- `Error.captureStackTrace`, `stack` and `cause` are host-defined or later additions; refuse reads of `stack`.

## Out of scope

- Class member kinds other than readonly fields and methods (T-P6-09)
- Class type positions (T-P6-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/class-heritage.test.ts`, `packages/front/test/fixtures/class-heritage/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-module.test.ts`; `packages/translate/test/**` → `packages/translate/test/class-heritage.test.ts`, `packages/translate/test/fixtures/class-heritage/**`

### 2026-12-14T22:40Z · wf77-impl-T-P6-06 · todo → claimed → in-progress → review
- Context: claimed fresh from main (`914d73d69`, plan(claim)); no earlier branch or worktree existed. Worktree `../tsl-T-P6-06`, branch `tsl/T-P6-06-class-heritage`.
- Did:
  - `packages/front/src/types.ts`: `recordClassShape(sf, statement, env)` (env = the checker and the program's files) judges heritage. `implements` is admitted (no run-time effect). `extends B`: B named by an identifier, no type arguments, resolved by symbol (`programClassOf`: a class statement with code in a project source, not a declaration file, not an installed package, not ambient). An admitted program base gives the record B's fields then the class's own; a method may be overridden, a redeclared field is refused; the class's methods are its own, then every base method it does not override (`RecordClassMethod.inherited`, with the declaring file). `Error` and the six NativeErrors (by the lib's own global symbol), or a class whose base is such an error class, give an `ErrorClassShape { error: <native> }` when the class adds nothing to the instance: no member, or a constructor that only forwards its plain parameters to `super` in order (arguments matched to parameters by symbol, front hygiene). Every other `extends` is refused TSL-E121 at the heritage clause ("has heritage — <why>", so the census keeps one group). Heritage is judged before genericity, as before. The type mapper declares a subclass record in shape order and refuses an error class's type TSL-E107 ("its instance is the modelled error value, which only `new` builds").
  - `packages/front/src/lower/module.ts` `lowerClass`: an error class is `extracted` with no record and no function; an inherited method `Sub.m` is the base's body lowered again over `self: Sub`, in the declaring file's context (its spans are there).
  - `packages/front/src/lower/expr.ts`: `new E(m)` of an error class of the program (identifier callee) resolves to the constructor row of its native base, so it is exactly `new <Native>(m)` (`Error.new`, T-P6-17): the record `{ name: <native>, message }`, the one thrown type.
  - DRT (`packages/drt/src/tsrunner.ts`, `compare.ts`): the Node capture of a thrown error adds `native` (nearest constructor on the prototype chain that is Error/a NativeError, by identity captured before user code) and `ownKeys` (own keys beyond `message`, `stack`); the comparator also accepts a user class whose native base is modelled and that has no such own key (T-P6-43's rule otherwise unchanged: `name` and `message` still compared, an AggregateError or a class with a field or a set `name` still diverges).
  - Tests: `packages/front/test/class-heritage.test.ts` (22), `packages/translate/test/class-heritage.test.ts` (3, real Lean vs fresh Node), `packages/cli/test/drt-class-heritage.test.ts` (2, DRT in real Lean), `packages/drt/test/error-throws.test.ts` (+3 cases, the old "user class diverges" case narrowed to captures without a native base); fixtures `packages/front/test/fixtures/class-heritage/**`.
- Decision (Instructions 2, dispatch): an overridden method called through a base-typed value is **refused, located** — no model by tag. Evidence: no method call through a value is lowered at all today (`p.norm1()` is TSL-E213 at the call, `records.ts#dispatch`, test "an overridden method is never dispatched"), and a method body cannot read `this` (TSL-E211), so no lowered code can reach a dispatch. A tag model belongs with the task that first lowers method calls.
- Decision (Instructions 3): `message`/`name` follow ECMA-262 §20.5.1.1 through the native constructor (the subclass's instance inherits the native prototype's `name`); the class identity is not modelled: `instanceof <program class>` stays TSL-E213 (`error-refusals.ts#isApp`), `stack` stays TSL-E214 (`stackOf`). The thrown-type model needs no `instanceof` (one thrown type).
- Instruction 4: T-P6-09 is not done, so only an absent or a purely forwarding constructor is admitted; a program-class base with any constructor stays refused (member rule).
- Scope amendments (§6.3, none in any active task's touches, checked against the 7 claimed tasks, all front mutation test files): `packages/front/src/lower/expr.ts` (the `new` site), `packages/drt/src/compare.ts`, `packages/drt/src/tsrunner.ts`, `packages/drt/test/error-throws.test.ts` (without them the DRT reports every thrown error class as a divergence: acceptance 2 cannot hold), `packages/cli/test/drt-class-heritage.test.ts` (only cli tests reach the pipeline, check-step 82 rule (c)), `packages/front/test/fixtures/class-type-positions/input.ts` (T-P6-05's heritage-refusal case `Point3 extends Point` is now admitted; it is `extends Object` so it stays a refused case), `packages/front/test/lower-panic.test.ts` (the panic sweep must reach the new contained reads: target `class-heritage` added, SWEEP lists updated). `vitest.config.ts`: `SPAWNING_TESTS` membership only (the cli DRT test and the translate test).
- Acceptance:
  - `npx vitest run packages/front/test/class-heritage.test.ts` → exit 0, 22 passed
  - DRT: `npx vitest run packages/cli/test/drt-class-heritage.test.ts` → exit 0, 2 passed (records 6 functions and errors `lookup`, `checkDigit`, `either`: 0 divergences, 0 harness, every error function threw); `npx vitest run packages/translate/test/class-heritage.test.ts` → exit 0, 3 passed (Node threw AppError, BadInput, Error, NotFound, OutOfRange; every name/message equals the Lean record)
  - census: `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0. Group `TSL-E121 class <name> has heritage`: zod 38 → 36, luxon 0 → 0 (luxon has no heritage group on main). Other groups that moved: `TSL-E121 class <name> member must be a readonly field declaration or a method` zod 1 → 2 (`ParseInputLazyPath implements ParseInput`: `implements` admitted, its mutable fields now refuse it); `TSL-E122 class <name> is generic` zod 1 → 2 (`ZodError<T> extends Error`: the base is admitted, the class is generic). TSL-C3 unchanged 65/524 (0.124): zod's remaining heritage is generic bases (`extends ZodType<…>`), out of scope.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 (a)/(b) path in the diff; the vitest.config change is SPAWNING_TESTS membership only)
- Pre-review gate: `npx vitest run packages/front` → exit 1 first (front-hygiene `.getText(sf) ===`, lower-panic sweep lists), fixed; then `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0, 325 passed (the other 144 files passed in the same full run, 8359 tests); `npx vitest run packages/drt` → exit 0, 403 passed; `npx vitest run packages/translate` → exit 0, 3205 passed; `npx vitest run packages/cli` → exit 0, 883 passed; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/class-heritage.test.ts packages/cli/test/drt-class-heritage.test.ts` → exit 0 (12); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 each for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (warnings: stale trackers on a branch, by design, and the T-P2-64 mutation-area overlaps).
- Tree: `dc7f21cddfb1edec08d4dd2d4f91f76a2f11c8f7` (HEAD `cc88a32a8`); base `914d73d69`.
- Baseline-only: n/a (no full run; the reviewer's §9 run decides).
- Probes (implementer mutations, each applied alone, targeted file run, reverted; script in the agent's scratch dir): killed 35 — M1 `implements` read as `extends` → class-heritage "Point3 extends Point…"/"implements alone"; M2 generic-base refusal removed → "NumBox"; M3 expression-base refusal removed → "Mixed"; M4 native-error test inverted → "Stamp"/"GenericStamp"; M5a not-a-class guard → "Point3 extends Point…" (extraction throws); M5b declaration-file guard → "FromLibrary"; M5c project-sources guard → "a base in an installed package"; M5d ambient guard → "FromAmbient"; M6 refused base admitted → "Counter2"; M7 redeclared field admitted → "a redeclared base field"; M8 inherited methods dropped → "Point3 overrides norm1…"; M9 base fields dropped → "Point3 extends Point…"; M10 override not filtered → "Point3 extends Point…"; M11 genericity before heritage → "Point3 extends Point…" (and census step 88); M12 error-class member refusal removed → "an error class that adds to the instance…"; M13a/b forwarding always true/false → same / "AppError, NotFound…"; M13c default parameter admitted, M13e arity unchecked, M13f symbol identity unchecked, M13g one-statement unchecked → "an error class that adds to the instance…"; M14 mapper error-class refusal removed and M15 lowering error-class branch removed → admitted-shape tests; M16 field-order sort removed → "Point3 extends Point…"; M17 inherited-method file context removed → "an inherited method of a base in another module…"; M18 `new` of an error class unmodelled, M19 `new` origin not tried → "`new E(m)` is the native constructor's call"; M26 qualified callee admitted, M27 any symbol taken as a program class → "only `new` of an error class of the program…"; M20 DRT subclass rule removed, M21 own-keys check removed, M22 unmodelled native admitted, M23 runner native never found, M24 runner own keys emptied, M25 runner counting `stack` → `packages/drt/test/error-throws.test.ts`. Survivors 2, both equivalent on reachable inputs: M13d (parameter modifiers admitted) — a parameter property's name binds the property symbol while `super(x)` reads the parameter symbol, so the symbol test refuses it anyway (probed `public`, `private`, `protected`, `readonly`, `override readonly`: all TSL-E121 with the guard removed); the guard stays as the stated rule. M5e (`symbol === undefined` refusal removed) — an `extends` identifier of a type-valid program always resolves; `undefined` only comes from a contained panic, where the guard keeps the read from passing `undefined` on (the lower-panic sweep of the `class-heritage` target covers that path). Removed as dead before review: a cycle guard (TS2506 makes a self-extending class ill-typed) and a rest-parameter test (a rest parameter can only reach `super` as a spread, which is not an identifier).
- Regenerated artifacts: `.reports/tsl/census/generality/{census.json,report.md}` changed (above); TSIR goldens and Lean corpus unchanged (steps 72, 74 exit 0); digest not touched.
- Flakes: none.
- Evidence: commits `3ed1a1ced`, `1d1c375c0`, `f50d9e199`, and the following on this branch.
- Deviations: 1. the DRT comparator change (accepted by this entry, reasoning above: the model builds the native base's record for an error class that adds nothing to the instance; class identity is outside the model and every in-subset observation of it is refused). 2. touches amended (above).
- Open: filed **T-P6-48** on main (`da4e131b5`): a class the lowering refuses is mapped structurally where ANOTHER module names its type (pre-existing T-P6-05 gap: on main `c(k: Counter)` in another module is `extracted`; an error class's type in another module is refused TSL-E101, not TSL-E107). Not caused by this task.
- Next: reviewer — the panic sweep (`packages/front/test/lower-panic.test.ts`) gained the `class-heritage` target; record its wall time under load (about 6 to 10 min here at load 15 to 35).

### 2026-12-15T00:25Z · wf77-rev-T-P6-06 · review (approved (train))
- Verdict: **approved (train)**. Not a solo exception: no §7 (a)/(b) path (the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only, which §8 counts as inside `touches`), not an exit task, `priority: normal`. Full gate left to the merge train (§9.1); "`pnpm check` exits 0" stays unticked for the train's line.
- §9.1 diff: every changed path is in `touches` (the amended list) or the §8 `SPAWNING_TESTS` hunk; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables met: `extends` of an admitted program class (base fields then own, inherited methods lowered again in the base's file), `extends Error`/NativeErrors for classes that add nothing to the instance (the task named Error/TypeError/RangeError; all six plus Error admitted, a superset by the same rule), `implements` admitted, every other `extends` TSL-E121 at the clause. Out of scope respected (constructors: only absent/forwarding, T-P6-09; class type positions untouched beyond the fixture swap). Pitfalls: `this` is refused in every method body (TSL-E211, `expr.ts`), so TSL-E311 has nothing to reach in an inherited method; `stack` stays TSL-E214.
- Deviations judged: (1) the DRT comparator change is accepted: it admits only a Node error whose nearest native base (by identity, captured before user code) is modelled and that has no own key beyond `message`/`stack`, and still compares `name` and `message`; a field, a set `name`, an AggregateError base stay divergences (tests reproduced). (2) touches amendments accepted (none in an active task's touches; the `class-type-positions` fixture keeps a refused-heritage case via `extends Object`). (3) the empty-prior-state claim matches main's history (`914d73d69` plan(claim)). (4) T-P6-48 filing is a separate pre-existing gap (reproduced below: a cross-module base type with a self-referencing method maps structurally / E118).
- §9.2 acceptance re-run (pre-rebase tree `6ba158bf2`): `npx vitest run packages/front/test/class-heritage.test.ts packages/drt/test/error-throws.test.ts` → exit 0, 42 passed; `npx vitest run packages/translate/test/class-heritage.test.ts packages/cli/test/drt-class-heritage.test.ts tests/vitest-projects.test.ts` → exit 0, 12 passed (DRT 0 divergences); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- §9.3 independent probes (throwaway fixtures, real extraction + translate + Lean oracle build; DRT where callable):
  - inherited method calling a non-exported helper of the base's module, base in another module: `Sub.calc` extracted, emitted, Lean oracle builds (`TsLeanProject.…Base.helper` referenced).
  - cross-module width subtyping (`ret(s: Sub): Base`, `Base[]` of subs, `Sub | undefined` → `Base | undefined`, a third module reading inherited fields): extracted and compile; down-casts `as Sub` refused by the translator (TSL-E512); `b === s` TSL-E303; DRT on these: 0 divergences (some notRun for pre-existing structural cross-module class types, T-P6-48 territory). Method entries are DRT harness on main as well (pre-existing, not this task's).
  - error classes: `new E("m").message`/`.name` TSL-E214, `const e = new E(..); throw e` TSL-E107, `cause` options TSL-E205 (same as native), `const C = E; new C(..)` TSL-E213, `instanceof` TSL-E213, `new Opt()` with an optional forwarded parameter extracted (same as `new TypeError()`); `P.prototype.name = "P"` / `Object.defineProperty(Q.prototype, "name", …)` at module level: TSL-E242 + the class TSL-E244 + throwers TSL-E217 (sound).
  - abstract base, static method, `new Q()` (TSL-E205), `Object.keys`/`JSON.stringify` of a subclass (TSL-E305): no unsound admission.
  - mutations (each applied alone, targeted files, reverted; script in the reviewer's scratch dir): R11 mapper field-order sort reversed → killed (class-heritage "Point3 extends Point…"); R15 base fields after own → killed (same); R12 native-error branch disabled → killed (4 error-class tests); R20 `new E` origin always `Error` → killed (front + translate real-Lean test); R17 runner also drops `name` from own keys → killed (error-throws runDrt divergence test); R3 runner native search stops at the first prototype → killed ("a thrown user subclass … agrees"); R22 error chain collapses to `Error` → killed (front + translate); R23 error-class base refused → killed; R25 error class outcome refused → killed; R26 E107 diagnostic not pushed → killed ("an error class's identity and type…"). Survivor 1: R2 runner also drops `cause` from own keys → survives. Judged non-blocking: a `cause` is unreachable from an admitted program (options TSL-E205, the instance's type TSL-E107), and the native-constructor arm already ignores own keys, so the subclass arm is no weaker than the native one; the doc comment names `cause` but no test pins it (note for a follow-up, not a bounce).
  - nit (non-blocking): `RecordClassMethod.inherited` is written but never read.
- Rebase: onto main `da4e131b5` (main moved by plan commits only: no code); applied cleanly; new head below. R4: the only listed regenerated artifact is the generality census: check-step 88 and 71-census-freshness exit 0 on the rebased tree (no regeneration change); TSIR goldens and Lean corpus unchanged (steps 72, 74, 75 exit 0); digest not touched.
- §9.5 pre-merge gate on the rebased tree: `npx vitest run packages/front` → exit 0, 145 files, 8360 passed (485 s, load ~24-41); `npx vitest run packages/drt` → exit 0, 403 passed; `npx vitest run packages/translate` → exit 0, 3205 passed; `npx vitest run packages/cli` → exit 0, 883 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 each for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (warnings: stale trackers on a branch, by design); `npx vitest run tests/vitest-projects.test.ts tests/check-plan.test.ts` → exit 0, 196 passed.
- Flakes: none. Baseline-only: n/a (no full run; the train's gate decides).
- Main moved after the gate (to `ebfb8b279`: plan commits and front TEST files of T-P2-128/T-P2-132 only, no `src`): rebased again, cleanly; re-ran what those commits can affect: `npx vitest run` of the 5 new front test files (mutation-specs-effects-{effects,params,specs,throws}, mutation-stmt) → exit 0, 56 passed; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0.
- full gate: pending (merge train).
train: ready

### 2026-12-15T01:15Z · wf77-train-2 · review → done (merge train, PROTOCOL §9.1)
- Train wf77-train-2 carried T-P6-06 alone (boarded at `5f8c4d281`, main `ebfb8b279`; `.git/tsl-train` written under the §5 lock). Stack: detached worktree `../tsl-train-wf77-2` at main; the branch applied as a fast-forward (no rebase change), stack top `5f8c4d281`.
- R4 on the stack top: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0, `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → exit 0, `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `git status` clean afterwards: no regeneration commit (digest not listed).
- full gate: train wf77-train-2, `pnpm check` on `5f8c4d281` → exit 1, baseline-and-flake-only: 96 steps, every step ok except vitest; 16447 tests, 4 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) + 1 load flake `packages/cli/test/drt-gate.test.ts` "leakyExit (shared worker, 3 cases): the death or block of the final settle is a `fault` divergence too, the cases agree" (`expected 0 to be greater than 0` at line 449; load 1-min ~15-20 during the gate). §11 rule 10: `npx vitest run packages/cli/test/drt-gate.test.ts` alone → exit 0, 44 passed (load 18.49 18.36 19.16). The same test is recorded as a load flake on main before this task (T-P6-07 handoff, load 33-65); T-P6-06's DRT change (`errorInfo` in `tsrunner.ts`) reads thrown errors only and does not touch the worker settle path. Baseline-only: yes (plus one §11.10 flake, re-run green).
- `pnpm check` exits 0 ticked from this run. Main did not move during the gate (`ebfb8b279` before and after).
