---
id: T-P6-395
title: "`JSON.stringify` of a class instance held at a plain type ignores its `toJSON`: a false equality is proved"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T21:03Z
size: S
priority: critical-path
depends_on: [T-P6-277]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/instance-with-to-json.test.ts"
  - "packages/front/test/fixtures/instance-with-to-json/**"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-466.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-466
---

# T-P6-395 — an instance whose `toJSON` its type does not show

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf196-impl-T-P6-277, from a probe. Silent: an edge of T-P6-316.

## Goal
`JSON.stringify` of a value that may be an instance of a class with a `toJSON` gives Node's text or is refused, whatever type the value is held at.

## Why
```ts
export class Q { readonly n: number; readonly y: string; constructor(n: number, y: string) { this.n = n; this.y = y } toJSON(): string { return "q" } }
type In = { readonly n: number; readonly y: string }
const lit = (s: string): In => ({ n: 1, y: s })
const mk = (s: string): In => new Q(1, s)
export function result(s: string): boolean { return JSON.stringify(mk(s)) === JSON.stringify(lit(s)) }
export function local(s: string): boolean { const p: In = new Q(1, s); return JSON.stringify(p) === JSON.stringify(lit(s)) }
export function chosen(s: string): boolean { const p: In = s === "a" ? new Q(1, s) : lit(s); return JSON.stringify(p) === JSON.stringify(lit(s)) }
```
Measured on `main` at d1226756c. All three are extracted and emitted; Node gives `false` for each (`"q"` against `{"n":1,"y":"a"}`). In Lean both arguments of the external are the one record `{ n := 1, y := s }`, and `(result s).run = some (.ok b) → b = true` is proved on the emitted text (axioms: `propext` only).

The type `In`, written in place, has the shape of `Q`, so it is mapped to the record of the class. `refuseUnserialized` (`lower/expr.ts`) asks the CHECKER's type at the argument for a `toJSON`, and `In` has none; R-Exact then calls the value exact, because `new Q` returns an object literal at the record. With an interface of the same fields in place of `In` the flow is refused TSL-E305. In a list, in a field and through a cast it is refused too.

## Read first
- `packages/front/src/lower/expr.ts`: `refuseUnserialized`
- `packages/front/src/ownership/exact.ts`: `flowExact`, `exactResultFunctions`, `sameKeys` and `classRecords` (T-P6-277: a class's record is not taken for another record in the deep reading)

## Instructions
1. Red first, against Node: the three forms above, a constant of the module, a parameter behind `//@ exact`, a class from another module, a `toJSON` that is a field holding a function, and controls with a class that has no `toJSON`.
2. One rule, of the VALUE and not of the type at the call: a value built by the constructor of a class with a `toJSON` is not exact for the deep reading. The class's functions are in the program (`Class.toJSON`), a refused one included: decide where that fact comes from so that a refused `toJSON` still counts.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/instance-with-to-json.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [x] An instance of a class without `toJSON` is accepted wherever it is today
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of `JSON.stringify` that calls `toJSON`: T-P11-11.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lib-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-27T21:03Z · obj-O1 · claim
- Branch `tsl/O1-instance-with-to-json`, worktree `../tsl-O1-instance-with-to-json`, on beeb03bc8 (`tsl/train-303-358-382`). `exact.ts` and `lib-call.ts` are held by T-P6-344, 382, 406, 334 (in the trains) and T-P6-371 too: the coordinator orders this task on the head of the second train, before T-P6-371, whose owner agrees; it is rebased when the train lands.

### 2026-12-27T21:17Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: `lib-call.ts` is not changed; `specs.ts` is (what `a:exact` says). The programs over Lean are rows of `unsound-programs` (`t395.ts`), which runs them in Node and in Lean, so they have no test file of their own; the first criterion names that test.

### 2026-12-27T21:51Z · obj-O1 · claimed → review (CCR-EL-466)
- **Base**: `64df73dbe` (`tsl/train-303-358-382`). Rebase when the train lands.
- **The rule** (`analyzeExactness`, `packages/front/src/ownership/exact.ts`): a deep read (`JSON.stringify`) of an exact value is refused `TSL-E305` when the value may be built by the constructor of a class with a `toJSON`. `builtWithToJson` follows the value through locals, calls and returns to a constructor; the fact is of the class's record (`PROTOTYPE_KEYS`), so a refused `toJSON` counts, and one that is `static` does not. A declared exact boundary cannot be followed: `a:exact` now says that no value there is an instance of a class with a `toJSON`.
- **False before, over real Lean** (axioms: `propext` only): `theorem neverDifferent (n) : (ofLocal n).run ≠ some (.ok false)` for `const p: Held = new Named(n); return JSON.stringify(p) === JSON.stringify(literal(n))`. Node gives `false`. The three programs of *Why* were refused already on this base (T-P6-293, the order of the keys); the same with one field were not. After: each is refused.
- **Evidence**: `npx vitest run packages/front/test/instance-with-to-json.test.ts` → 29 passed; with the old `exact.ts` 15 failed, 14 passed. `packages/translate/test/unsound-programs.test.ts` with the old code: 1 failed (`t395.ts` `ofCall`, `ofLocal`, `ofChoice`, "false statement"). Now, with `false-theorems`: 31 passed. `verify`, `reliance-id-collision` and `spec-gate` pass; the 17 front test files on exactness and ownership: 3393 passed, before the rebase. `pnpm typecheck:packages` → 0. `node scripts/record-tsir.mjs --check` → exit 0.
- **`compare-outputs --base 64df73dbe`**: 12 of 660 programs changed. Eleven change only the note of `a:exact`; the twelfth is `unsound-programs`, which has the new file. No program lost. Their recordings are made again.
- **Mutants by hand**: 10, all killed by the front test.
- **Lost**: only a value that may be an instance of a class with a `toJSON`, given to `JSON.stringify`. A copy (`{ ...made(n) }`), a class without one, `Object.keys` and the shallow reads stay.
- **`PROTOTYPE_KEYS` and `notePrototypeKeys` are not changed**: T-P6-371 moves both to `prototype-keys.ts`, and can.
- **Beside the task, asked by the coordinator**: `t427.ts` of `unsound-programs`, 39 forms of a predicate that claims what is false at `find`, `filter`, `every` or a call (row `narrowing-find` of T-P6-427). No statement rests on the claim today, since each later place checks the value; a rule that loses that turns a row red. No row is red now, so it had no red run.
- `pnpm check` is deferred (§9.2).

### 2026-12-27 · obj-O1 · after the review of obj-O1-rev-430; rebased onto b0f5a054d (`tsl/train-303-358-382`)
- The assumption `a:exact` named only an instance of a class. An object that inherits a `toJSON` from an object (`Object.create({ toJSON() { … } }, …)`) kept the promise and made the theorem false. It now says that no value has a `toJSON`, own or inherited: `specs.ts`, `exact.ts`, EL-COMP-007 §6.
- `ofEarlyReturn` is a new row: the class comes from a return that is not the last. The reviewer's mutant `returns.slice(-1)` survived 29 rows and fails this one.
- The recordings are made again on this base: 9 written, 0 dropped.

### 2026-12-27T22:35Z · obj-O1-rev-430 · review → done (joins `tsl/train-303-358-382`; its gate and merge are the train's)
- **Attacked** at 598b8d404 with 119 generated programs, each once with a class that has no `toJSON` and once with one: the method inherited, quoted, computed, a get accessor; static factories, methods and accessors that give an instance; values through generics, unions, `unknown`, casts, callbacks, helpers with loops, `try`, `switch`, recursion, defaults, `Promise`; in lists, tuples, dictionaries, `Map`s and fields; the replacer, `structuredClone`, `Date`. 39 are accepted without a `toJSON`. With one, only the two copies (`{ ...mk(n) }`, `const { n } = mk(n)`) are, and Node writes them alike. No false result found. These programs were read against the front end and Node; I built no theorem of my own for this task.
- **Not tried**: an instance from a library outside the program, and one from another module beyond the author's rows (`ofFar`, `ofFarCall`).
- **Findings, both closed in ffa1871fd**: the assumption of `//@ exact` left out an object that inherits a `toJSON` from no class; `returns.slice(-1)` in `builtWithToJson` survived. Of my 4 mutants the other 3 were killed at once.
- After the rebase (`git range-diff`: the two commits are unchanged) I read the new commit and ran nothing: the author ran the 4 test files (64 passed), and the train runs the gate.
