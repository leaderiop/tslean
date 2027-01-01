---
id: T-P6-249
title: "A spread argument of a port operation with a rest parameter (`port.op(...xs)`) is refused TSL-E214"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-31T22:48Z
size: S
priority: normal
depends_on: [T-P6-240, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/lower/expr/arguments.ts"
  - "packages/front/src/lower/expr/ext-call.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/tsir/test/port-operation-flows.test.ts"
  - "packages/front/test/port-operation-spread.test.ts"
  - "packages/front/test/fixtures/port-operation-spread/**"
  - "packages/translate/test/port-operation-spread.test.ts"
  - "packages/translate/test/fixtures/port-operation-spread/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-803.md"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/translate/src/expr/arguments.ts"
  - "packages/translate/test/support/port-run.ts"
  - "packages/translate/test/port-operation-argument.test.ts"
  - "packages/translate/test/literal-of-many-elements.test.ts"
  - "packages/translate/test/value-printer-guard.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-803
---

# T-P6-249 — a spread argument of a port operation

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-impl-T-P6-240, from its probes. Loud: a located refusal.

## Goal
`port.op(a, ...xs)` is admitted where `f(a, ...xs)` is, for a function `f` of the program with the same rest parameter.

## Why
```ts
interface Port { readonly all: (...ns: readonly number[]) => Effect.Effect<string> }
export function spread(ns: readonly number[]): Effect.Effect<string, never, Port> { return Effect.gen(function* () { const p = yield* PortTag; return yield* p.all(...ns) }) }
```
is refused TSL-E214. `lowerPortOperation` (`adapters/effect.ts`) lowers each argument by itself, and a `SpreadElement` is no expression. A call of a function of the program packs its trailing arguments into one list (`lower/expr.ts#lowerRestArguments`, T-CHK-25), whose items may be spreads. T-P6-240 keeps the arguments of a port operation one by one in TSIR, as EL-COMP-011 §10 states, and the translator writes the list (`effect.ts#operationArguments`): a `libCall` argument has no spread form.

## Read first
- `packages/front/src/lower/expr.ts`: `restCallOf`, `lowerRestArguments`
- `packages/tsir/src/flows.ts`: `argumentTarget`; `packages/translate/src/effect.ts`: `operationArguments`

## Instructions
1. Red first: a spread alone, after a fixed argument, between two arguments, of a list whose elements are converted; a spread at a fixed parameter and a spread of a tuple stay refused.
2. Prefer one rule for both calls: the port operation packs its rest list as `lowerRestArguments` does, and the site of the packed argument is the rest parameter itself. The packing in `operationArguments` and the element target in `argumentTarget` then go, and EL-COMP-005 §6.1 and EL-COMP-011 §10 say so.
3. The rule for an omitted argument is written twice: `effect.ts#absentArgument` (T-P6-240, while `expr.ts` was held by two tasks) and `expr.ts#omittedArguments`. Give it one owner, which also takes `expr.ts` in the translator into `touches`.
4. R-External reads the arguments of the call: the packed list must hand it the same places.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/port-operation-spread.test.ts packages/translate/test/port-operation-spread.test.ts` → exit 0, red before the fix, with rows that run the computation in Node and in Lean
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The DRT oracle of an operation with a rest parameter (refused, EL-COMP-009 §7.6).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/arguments.ts`, `expr/ext-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-31T22:48Z · obj-O7 · claimed
- By order of the coordinator, after T-P6-356. Reviewer: a7fb9eca0ca867727.
- `touches`: the change record, the recordings and the provenance rows in place of the two READMEs.
- Overlap in a file with an active task: `flows.ts` and spec 005 (T-P6-346), `ext-call.ts` (T-P6-356, my own), `external.ts` (T-P6-330).

### 2027-01-01T00:06Z · obj-O7 · claimed → review (the content; the whole suites are queued)
- **What it does.** The arguments of a port operation are packed as those of any call of the program (`lowerRestArguments`), so `port.op(a, ...xs)` is accepted, also with a `Set`, a `Map` or a string after the dots. The argument of the TSIR call is the list itself. The packing in `operationArguments` and the element target in `argumentTarget` are gone.
- **A static accessor of a service class with a rest parameter** packs the same way. Before, its arguments were lowered one for one, where the function takes a list.
- **One rule for an omitted argument:** `absentArgument` and `omittedArguments` in `translate/src/expr/arguments.ts`, for the calls of the program, the port operations and the callbacks of the Effect rows.
- **The assumed contract of the port (spec 011 §5).** The list is made by the call, so the entry is written where its elements could be written by a handler, and not for a list of numbers or an empty one. This is the place to look at first: an entry that is missing would be silent in the report. R-External judges the call without the entry as uncontracted, so a shared object in the list is refused there and not let through.
- **Still refused:** a spread at a fixed parameter, of a tuple, and of `string | readonly string[]`. A port with an overloaded operation or a tuple as its rest parameter is refused as a whole, as before.
- **Tests.** `port-operation-spread`: 16 in front; in translate each function of two modules runs in Node over a port that records what it is given, and in the Lean compiler over one that answers only to the same. The harness of `port-operation-argument` moved to `support/port-run.ts`, which both use. `tsir/test/port-operation-flows` has the new sites.
- **Mutants by hand:** 10, of which 9 are killed, two only after new rows. The tenth writes `()` for `JsVoid.dropped`, which Lean coerces to the same value.
- **Real programs:** no refusal appears or goes. The 6 uses of the report stand in functions of qadi that are refused first for other reasons, so this task alone opens none of them.
- **Regenerated:** one recording changed (`port-operation-argument`) and one is new. `gen-tsir-goldens --check` 54 and `gen-corpus-lean --check` 161, byte-identical.
- **Found, older, and not repaired:** a service whose operations are typed by a literal in the class (`Context.Service<Svc, { readonly op: … }>()`) has each of its calls refused, TSL-E214, without a spread too. None of the vendored programs writes that, by a search of the text.
- **Not run yet:** the whole suites of tsir, front and translate. They are in the queue, and their numbers follow. `pnpm check`, cli and drt are left to the gate.

### 2027-01-01T02:06Z · obj-O7 · rebased on 0f4803489 (T-P6-537), content as approved at 6ad45726f
- **The source is the same:** the patches of `front/src`, `tsir/src`, `translate/src` and `spec` have the ids they had. `check-lost-lines` has nothing to read.
- **Recordings:** `record-tsir --all` wrote two, `port-operation-argument` (the one conflict) and `port-operation-spread`. The first differs from its base by as many lines as before the rebase.
- **Run on this head:** type check, the touched tests, `vitest-projects` and `gates-on-the-repository`, all green.
- **Whole suites:** tsir 2,708 passed, 62 files, on 6ad45726f before the rebase. front and translate are run by the gate of landing place 1, as agreed with the coordinator.

### 2027-01-01T04:59Z · obj-O6 · reviewed, done (on 58a7861ff)
- **No finding.** The source is the patch that I read: same `git patch-id` in the joined tree as at 2e0fc4f61.
- **The entry of the contract:** I tried 34 calls, each on a port of its own. It is there wherever a handler could write something that the list holds, and missing only for numbers, strings, an alias of a number and an empty list. For a list of a union of string literals it is written although it is not needed. If it were missing, the call would be refused by R-External, so that would not be silent.
- **The packing:** sets, two spreads, a spread of a choice, and omitted and fixed parameters before the list have the right items, and Lean accepts each that is emitted. I found no reader of the old form in `cli`, `drt` or `smt`.
- **Run by me on 6ad45726f:** both new tests and five related files, 95 of 95.
- **The repaired row of `literal-of-many-elements`** (38f7bf1d2) is read and right; I did not run it.
- **Still refused, and not of this task as I read the code:** `p["op"](…)`, `(p.op)(…)` and `(c ? p.a : p.b)(…)`, TSL-E214. I did not try them on main.
- **From the gate of landing place 1 on 58a7861ff, not run by me; I read its records and logs:** all 32 checks green. Whole `front` 23,148 tests in 393 files, `translate` 5,856 in 458, `tsir` 2,711 in 62; `cli` and `drt` whole are green too.
- **The recordings that were made again for the joined tree** (9833c7ba9, 58a7861ff) I did not read; the gate's `recorded-tsir` is green.
- `pnpm check` is left to the sentinel (PROTOCOL §9.2).
