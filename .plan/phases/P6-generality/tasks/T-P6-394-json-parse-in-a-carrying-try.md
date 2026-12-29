---
id: T-P6-394
title: "`JSON.parse` in a `try` that carries a local is emitted, and Lean rejects the project"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-29T16:19Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/json-parse-in-a-carrying-try.test.ts"
  - "packages/translate/test/fixtures/json-parse-in-a-carrying-try/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/README.md"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-394 — `JSON.parse` in a `try` that carries a local

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf191-rev-T-P6-296, from a probe of its review. Loud: Lean rejects the module. It has nothing to do with a field write: a plain `let` shows it.

## Goal
`JSON.parse` in a `try` block builds in Lean, whatever the block assigns.

## Why
```ts
export function a(): number { let n = 0; try { n = JSON.parse("{") as number } catch { n += 7 } return n }           // extracted, Lean rejects
export function ok(b: boolean): number { try { return JSON.parse(b ? "{" : "4") as number } catch { return 7 } }     // builds
```
Measured on 2a1143335: `Application type mismatch: Json.syntaxError has type TslValue but is expected to have type TslValue × JsNum`. A `try` whose handler reads a local the block assigns runs its steps at the error type `ε × σ`. `JSON_PARSE_ROW` passes the thrown value at `ε`, so the call must run at `ε` and be lifted, as `atDeclaredError` (`expr.ts`) already does for a call that hands a function on. One such function fails the `verify` of the whole project.

## Read first
- `packages/translate/src/expr.ts#atDeclaredError` and its three callers (T-P6-190)
- `packages/translate/src/adapters/json.ts#JSON_PARSE_ROW`

## Instructions
1. Red first, against Node: the program above, `as unknown`, a cast to a record, two locals carried, a field write in the block, a loop in the block, a nested `try`.
2. One rule: a call whose emission takes a value of the error type runs at the declared error type. Find every row that passes one, not `JSON.parse` by its name.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/json-parse-in-a-carrying-try.test.ts` → exit 0, red before the fix, each function compared with Node in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An external call in a `try` (`TSL-E239`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/arguments.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-29T16:19Z · obj-O6 · todo → claimed
- `touches`: whether a call passes a thrown value is what its facade row knows, so the rule is in `facade.ts`, `adapters/json.ts` and `expr/lib-call.ts`. `expr/arguments.ts` is held by T-P6-252 and not needed. Probed on 29bb600e6 in a carrying `try`: `toFixed`, `repeat`, `reduce` with no start and `map` build; only `JSON.parse` is rejected. Branch `tsl/T-P6-394`.

### 2026-12-29T16:30Z · obj-O6 · claimed → review
- Did: a facade row says `passesThrown` when its term holds a value that the call may throw (`facade.ts`, `adapters/json.ts`). `expr/lib-call.ts` then writes the call at the declared error type in a block of a carrying `try`, as `atDeclaredError` does for a call that hands a function on.
- Every row that passes one: the test asks Lean for the type of each name of the facade and takes those with an explicit argument of the error type of their `JsResult`. They are `Json.parse` and `Json.parseAs`; a new row of that kind without the mark is red.
- Acceptance:
  - `npx vitest run packages/translate/test/json-parse-in-a-carrying-try.test.ts`: exit 0, 3 passed. 14 functions, 4 inputs each, Node against real Lean. Without the rule Lean rejects the module.
  - `gen-corpus-lean.mjs --check`: exit 0, 161 files byte-identical
  - 7 neighbouring test files: exit 0, 146 passed; `npx tsc -p packages/tsconfig.json --noEmit`: exit 0; `record-tsir.mjs --check`: exit 0
  - `pnpm check`: not run (deferred, §9.2)
- Tree: 38e1488753d924849a4e147917aea85729f7ed7c (2611f91da); base 4b261ce9c
- Baseline-only: no
- Probes: 6 mutants by hand. 4 killed at first; "every row in such a block" lived, got the control `anotherCall` and is killed; "the chain without the rule" is killed by `function-value-in-place.test.ts` (no row that passes a thrown value has a receiver).
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: 2611f91da
- Deviations: 1. `JSON.parse(s) as unknown` is refused by the front end (`TSL-E101`), so the row writes `const u: unknown = JSON.parse(s)`. 2. The field write is on a `let` of a union, the form that T-P6-296 admits; the others are `TSL-E314`.
- Open: none
- Next: nothing

### 2026-12-29T16:43Z · obj-O1-rev-262 · review → done
- Read: the diff in full. A row that passes a thrown value runs at the declared error type and the block lifts it, so the state that goes with the throw is the one at the call. In a closure the mark `carrying` is off, so nothing changes there.
- My own programs, each compared with Node through the DRT, 60 cases, real Lean: 15 functions that are equal, among them two nested carrying `try`s with two locals, three levels, `finally` that assigns, that parses and throws itself, and that runs after an early `return`; `continue` and `break` with `finally` in a loop, `while` in the block, `switch`, `&&`, two parses in one expression, a parse in a callback of the block and a `try` in a callback, a helper that throws. None differs.
- The front end refuses (`TSL-E240`, `TSL-E101`, `TSL-E205`) a second kind of throw beside `JSON.parse` in one function, `throw e` of the caught value, and `instanceof` on it: these were not compared.
- Seen, and not of this task: where the `SyntaxError` leaves the function (also without any `try`) the DRT says "different", since Lean throws the text `SyntaxError` and Node an error with a message.
- Ran: the new test file, 3 of 3. No mistakes by hand of my own; the author's six are in his entry. Not run: `pnpm check` (sentinel).
