---
id: T-P6-461
title: 'Two keys nobody knows lead to Function, and a read stays proven: `h[c][c](code)()` with `c` = "constructor" at run time'
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-28T04:03Z
size: M
priority: critical-path
depends_on: [T-P6-455, T-P6-457]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/support/computed-keys.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "packages/front/src/lower/function-through-a-key.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/front/test/unchecked-index-uses.test.ts"
  - "packages/front/test/value-of-a-claimed-literal.test.ts"
  - "packages/front/test/support/function-keys.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/literal-node-text/**"
  - "packages/front/test/fixtures/literal-node-text-any-code/**"
  - "packages/front/test/fixtures/module-statements/**"
  - "packages/front/test/fixtures/module-statements-any-code/**"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/front/test/fixtures/ownership-exact-any-code/**"
  - "packages/front/test/fixtures/panic-module-state/**"
  - "packages/front/test/fixtures/panic-module-state-any-code/**"
  - "packages/front/test/fixtures/unchecked-index-names/**"
  - "packages/front/test/fixtures/unchecked-index-names-any-code/**"
  - "packages/front/test/fixtures/unchecked-index-uses/**"
  - "packages/front/test/fixtures/unchecked-index-uses-any-code/**"
  - "packages/front/test/fixtures/panic-function-key/**"
  - "packages/front/test/fixtures/value-of-a-claimed-literal/**"
  - "packages/translate/test/fixtures/unsound-programs-any-code/**"
  - "packages/translate/test/fixtures/unsound-programs-any-key/**"
  - "packages/translate/test/fixtures/optional-constant-of-an-arrow/**"
  - "packages/front/test/node-modules-that-run-code.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "spec/changes/CCR-EL-486.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-486
---

# T-P6-461 — a call of what a key nobody knows gave can be a call of Function

> **Filed 2026-12-28T02:50Z under PROTOCOL §16** by obj-O6, on the coordinator's order. Found while T-P6-455 was written. A known false result until it is closed; an edge of T-P6-316.

## Goal
In code the model does not run, a function that came out of a read under a key nobody knows can be Function, or the constructor of an async or a generator function. A call of it that can be given a text builds code, which can change what a module exports.

## Why
```ts
export const S: { readonly v: number } = { v: 1 }
class C { readonly v: number; constructor(v: number) { this.v = v } }
const h = new C(1)
const c = ["con", "structor"].join("")
type O = { [key: string]: object }
export const evil = (at: string): void => {
  const code = "import(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"
  const o: object = ((h as unknown as O)[c] as unknown as O)[c]!
  ;(o as unknown as (s: string) => () => void)(code)()
}
export const read = (): number => S.v
```
After `evil(import.meta.url)`, `read()` is 2 in Node; `read` is extracted. The first key gives the class, the second one its `constructor`.
`computedKey` counts such a read as "any code" only where the type of the object is a function, and a cast makes that type wrong. This is older than T-P6-455, which closes the prototype and the class, not Function.

Accepted, so false:
- in one step, in steps through constants, and through an `any` that a constant holds (run in Node by obj-O6)
- `(async () => {}) as unknown as Record<string, …>`, then `f[c]!(code)()`; a tagged template as the call (judged on tsl/O1-roots by a596cfcbf3abba6f2, not run in Node)
- not measured: a generator function

Closed by T-P6-457 on its branch, so not built here: `Reflect.get` twice, also taken by a pattern; a computed key in a pattern; `x.constructor.constructor` written out; `any` as the type of the object.

## What was tried
Counted with `compare-outputs` over 658 programs, on T-P6-455:
| Rule | Declarations lost |
|---|---|
| some code reads under an unknown key, and some code calls a function it does not show | 135 |
| the object is not shown to be a plain one, and some code takes a value that is no function to the checker for one | 118 |

Most of them are in tempo, which is counted in two configurations: ordinary reads such as `dict[k]`, `Math[method]` and `xs[i]` set the first half, and any cast in the program sets the second. The halves have to be joined by the way of the value.

## Read first
- `packages/front/src/lower/module-init.ts`: `keyedRead`, `keyNames`, `callsStranger`, `buildsAnything`
- EL-COMP-005 §2.1

## Instructions
1. Start at the call, not at the read: a call, a `new` or a tag that can be given a text. Follow the callee back, in any number of steps, to a read under a key nobody knows.
2. One unknown key on an object the source shows reaches the members of that object, not Function: `dict[k]`, `Math[method](x)`. A second one, or a receiver that is itself a function, does.
3. A value whose way is lost, through a field, a parameter or a container, counts as reached.
4. Count the rule on all programs before it is built out, and name each lost declaration.
5. Rows: each form above, run in Node; the controls of instruction 2.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/function-through-a-key.test.ts` → exit 0: each form above is refused, red before; the controls stay accepted (green in the run of 2026-12-29 on 0d21174ae)
- [x] Hand-applied mutants are killed (first review, on 0980d4e45)
- [x] `node scripts/compare-outputs.mjs --base <base>`: each lost declaration named and explained (the author's entry: 31 of 723 programs against da2c48568, each with its cause)
- [x] EL-COMP-005 §2.1 states the rule, and no text names the hole as open any more (it says that the class stays open until T-P6-490)
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T04:03Z · obj-O6 · todo → claimed
- Both tasks it depends on are written and joined on `tsl/O1-T457-T455`, not on main yet; this one is built on that branch. The count of instruction 4 comes first.
- To the entry of T-P6-455 of today: `compare-outputs` changes only the text in 11 programs, not in 10.

### 2026-12-28T23:59Z · obj-O6 · claimed → review
- **Did**: what a key nobody knows reads out counts as any code where its value goes on, whatever is read and whatever its type says (CCR-EL-486). A test with `typeof` ends it. `packages/front/src/lower/function-through-a-key.ts`.
- **On the joined tree**: `t427.ts#rec`, `numIdx`, `numTuple`, `recKey` and the whole of `t468.ts` read or write under such a key and would refuse the state of all the other unsound programs. They stand, unchanged, in `unsound-programs-any-code` and `unsound-programs-any-key`; `t468.ts` alone, because beside a call it no longer has Node's value when it runs alone. `optional-constant-of-an-arrow/read.ts` reads its lists at a written index.
- **Tree**: 8d514400be9414600aac2a76e14df25df9943278; base da2c48568 (tsl/O6-joint-1). Baseline-only: no. Branch `tsl/O6-joint-2`, commit dab30bcaf.
- **Evidence, one time for the three tasks, on the joined tree**: step 89 (`run-check.mjs --step 89-generality-proofs 89-unsound-programs`; the partial run passed, exit 3 is what it says of every partial run): SemverProofs 27 of 27 PROVEN, TempoProofs 82 of 82 PROVEN, 20 of them under the condition of the keyed reads; the unsound programs 22 of 22 tests. `compare-outputs` against da2c48568: 31 of 723 programs changed, 17 new, 0 gone. In 30 of the 31 no declaration that both sides have changes its status; what differs is the new entries, rows that moved to a program of their own, the bodies whose rows were rewritten, numbers of entries and one sentence of a message. The 31st is tempo's own `tsconfig.json`, 69 extracted before and 18 after: it takes in the test files, and `ts-lean` refuses that project whole (TSL-E001, no `@types/node`). `record-tsir --check`: 496 recordings are what the front end gives. tsc 0, front hygiene ok.
- **Not run**: `pnpm check` (left to the sentinel, §9.2), Stryker (D-21), the whole suites.
- **Open**: the class is NOT closed. A program that changes a built-in prototype (`Object.prototype.toString` too) is refused by T-P6-490's rule, which is not on main.
- **Next**: `done` by the reviewer.

### 2026-12-29T01:30Z · obj-O6-rev-382 · review → done (head 0d21174ae)
- **Did**: compared the joined commits with the ones I approved. `git range-diff 0980d4e45^..0980d4e45 0af3fc2b7^..0af3fc2b7`: context, import lines, and the message of the refusal, which now ends with main's own addition as well; no line of the rule. Read d990c7103: the four rows of `t427.ts` and the whole of `t468.ts` stand unchanged in programs of their own, `optional-constant-of-an-arrow/read.ts` reads at written indexes, and three tests write their settings with `programConfig`.
- **Tree**: ead6f019e, base da2c48568. The code is the one of 0d21174ae; only task files differ.
- **Commands**: vitest of `function-through-a-key.test.ts` and `unsound-programs.test.ts` on 0d21174ae: 579 of 579. My own programs of the review against Node, once more on that head: 370 programs in seven sets (keyed reads, reflect, panic and state), none false, each answer the same as at the first review.
- **Taken from the author, not run by me**: step 89 (27 of 27 and 82 of 82 PROVEN), `compare-outputs`, `record-tsir --check` (496 current), `tsc`.
- **Not run**: `pnpm check` (left to the sentinel, §9.2), Stryker (D-21).
- **Mutants**: none new on this head; those of the first review stand, because no line of the rule changed.
- **Valid for**: this head, and one move of it if range-diff shows only "=" or context.
- **Baseline-only**: no. **Regenerated artifacts**: none by me. **Flakes**: none.
- **Open**: the class is not closed before T-P6-490 is on main (a changed built-in prototype).
