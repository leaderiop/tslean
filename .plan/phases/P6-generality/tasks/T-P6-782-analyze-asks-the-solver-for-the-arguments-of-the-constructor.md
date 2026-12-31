---
id: T-P6-782
title: "`ts-lean analyze` asks the solver for the arguments of a constructor that computes its fields"
phase: P6
lane: drt
status: done
owner: obj-O9
claimed_at: 2026-12-31T14:14Z
size: M
priority: normal
depends_on: [T-P6-637]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/plan.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/test/made-object.test.ts"
  - "packages/smt/test/encode-rounding.test.ts"
  - "packages/smt/test/precision.test.ts"
  - "packages/smt/test/string-bound.test.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/analyze-lean-replay-real.test.ts"
  - "packages/cli/test/fixtures/analyze-members/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-785.md"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-785
---

# T-P6-782 — `ts-lean analyze` asks the solver for the arguments of a constructor that computes its fields

> **Filed 2026-12-31T12:34Z** by obj-O9 on the coordinator's order: the part that T-P6-637 left. It belongs to O9, and O9 is not complete without it.

## Goal
A counterexample of a method or a get accessor is REFUTED also where the constructor computes the field that the method reads.

## Why
Since T-P6-637 `analyze` looks for the call that makes the object, and tries arguments that it takes from the fields of the counterexample. Where the
constructor computes a field, no field has the value of the argument, so a claim that is false stays `unconfirmed`:

```ts
export class Far {
  readonly n: number
  constructor(n: number) { this.n = Math.abs(n) }
  //@ ensures __result > 0
  above(): number { return this.n }        // false for new Far(0)
}
export class Flag {
  readonly n: number
  readonly ok: boolean
  constructor(n: number) { this.n = n; this.ok = n > 0 }
  //@ ensures __result
  falseOk(): boolean { return this.ok }    // false for new Flag(0)
}
```

## Read first
- The task file of T-P6-637 with its handoff; EL-COMP-010 §7
- `packages/smt/src/encode.ts` and `reify.ts`; `calledOn` in `packages/cli/src/class-objects.ts`, `calledAs` in `packages/cli/src/replay-target.ts`

## Instructions
1. Red first: `Far.above` with `new Far(0)` and `Flag.falseOk` with `new Flag(0)`.
2. The input of the query is the arguments of the constructor, and the object is what the encoding of the constructor returns. A model for which it throws is no input.
3. Every counterexample is confirmed as today before it is reported: Node makes the object with those arguments and calls the member, and Lean is asked with the same ones. The solver alone refutes nothing.
4. Where the encoder cannot read the constructor, or nobody can call it, the search of T-P6-637 stays and the answer does not change.
   `Math.abs` was outside the encoded subset, so `Far` could not be asked. The encoder reads it now, in every function and not only in a
   constructor (allowed by the coordinator, 2026-12-31): it is exact on every number, as the negation is. An answer that was `unknown` for
   `Math.abs` alone changes with it, and the handoff lists each one in the recorded programs.
5. BOUNDED keeps its question about every record of fields, or the spec and the row say what it covers.

## Acceptance criteria
- [x] `Far.above` is REFUTED with `new Far(0)` or `new Far(NaN)`, both false in Node, `Far.nonZero` (`__result !== 0`) with a zero, and `Flag.falseOk` with `new Flag(0)`, and Lean agrees: `npx vitest run packages/cli/test/analyze-lean-replay-real.test.ts` → exit 0, red before the change
- [x] No REFUTED for an object that the constructor cannot make: `Far.value` (`!(__result < 0)`) and a constructor that throws have a row each.
      The claim was `__result >= 0` when the task was filed, which is false: `new Far(NaN).value()` is NaN, and `NaN >= 0` is false in Node. REFUTED is right for it.
- [x] `Math.abs` of the encoder gives what Node gives for NaN, both zeros, both infinities, fractions, the safe integers at both ends and beyond them
- [x] No answer says more than it covers (instruction 5)
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An object that needs a series of method calls to be reached.
- An object that only a static method makes (`Given.of`) compared with Lean.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T14:14Z · obj-O9 · claimed
- Branch `tsl/T-P6-782`, on main with T-P6-637, on the coordinator's order. No task in work names a file of `packages/smt/src`, and no branch has this number.
- Taken along, from the review of T-P6-637: the reason in the row when Node cannot load the module, and what `calledAs` says when only the number of arguments differs.

### 2026-12-31T21:14Z · obj-O9 · claimed → review
- **What it does:** where no call is known that makes the object of a counterexample, the solver is asked again with the arguments of the constructor as the inputs (`make` in `encode.ts`, `makerOf` in `reify.ts`). Its answer is the first call that is tried (`from` in `class-objects.ts`). Only the run in Node confirms, and Lean gets the same arguments. That query is never BOUNDED and says nothing when it has no model. EL-COMP-010 §7, CCR-EL-785.
- **An exact model is taken first,** then one of the havoc tier, up to three rounds. A constructor that code outside cannot call is not asked for (`canMake`), so the answer of `Closed.value` does not change.
- **Now REFUTED, and Lean agrees:** `Far.above` (`new Far(NaN)`), `Far.nonZero` (`new Far(-0)`), `Flag.falseOk` (`new Flag(0)`), `Moved.plus` (`new Moved(11, false)`). Still unconfirmed, as they have to be: `Far.value`, `Moved.value`, `Never.value`, `Closed.value`.
- **The example of the task was wrong:** `Far.value` with `__result >= 0` is false for `new Far(NaN)`. The row has `!(__result < 0)` now.
- **`Math.abs` is encoded for every function,** exact on every number. Compared with Node on 25 numbers, with a claim that only NaN breaks and one that only -0 breaks (`1 / x`), both confirmed in Node.
- **Answers that change with it,** asked of all recorded programs, `fixtures` and `.reports` (1154 files, 9 functions with `Math.abs`, three of them in two modules, depth 3). Each was `unknown`:
  - `magnitudeBy` and `flooredMagnitudeBy` (`constant-kernel-budget`): `no-fail` is BOUNDED. Node gives 4 for each of four lists.
  - `magnitudes` (`constant-kernel-budget`): counterexample `([], Infinity)`, in Node `Infinity`.
  - `arg` (`cast-option-unwrap`): counterexample `([-31891.75], -0)`, in Node `31891.75`, no safe integer.
  - `f` (`a.ts` of a recorded program about a changed `Math.abs`): counterexample `(-Infinity)`, in Node `Infinity`. Run with the built-in `Math.abs`.
  - The other four (`Far.constructor`, `biggest`, `signOrAbs`, `secsToOffset`) have no query or stay `unknown` for another reason. No golden, census or report holds one of these answers.
- **From the review of T-P6-637:** the row says why Node ran none of the calls (the module does not load, the time was up), also for an object inside another one. When only the number of arguments differs, `calledAs` says that.
- **Mutants by hand:** 24, all killed (`.tmp/hm782.txt`, `.tmp/hm782b.txt`). Six lived in the first run and have rows now.
- **Pinned scripts:** four hashes in `string-bound.test.ts` change. Without the line of `numAbs` each script has its old hash.
- **Ran, exit 0:** type check; every test file of `packages/smt`; `tsrunner.test.ts`; `analyze-bigint`, `-call-of-another-module`, `-class-objects`, `-declared-values`, `-lean-replay-build`. `analyze-lean-replay-real`: 13 of 13 tests pass, but the file was red for two recordings of older forms of the fixture that its list still named. They are dropped in the next commit, and it runs again.
- **Still runs,** and its result follows as a message to the reviewer: the other `analyze` files, `smt-differential`, `lean-comparison`, `gave-up`, `report`, `pipeline`, `a-defect-is-loud`, `two-numbers`, `import-layers`, `mutation-scope`, four gate parts, `check-gate-readers`, `record-tsir --check`.
- **Base:** main at 3c5ca51ef. The first commit holds the work of the stopped agent as it was left; it has been read whole and has no mutant in it.
- **Limits:** a constructor with a call, a `try` or a list literal is not asked for, nor is an object in a parameter, inside another object, or one that only a static method makes.
- **Not run:** whole suites, `pnpm check`. They run at the landing.

### 2026-12-31T22:08Z · obj-O9 · review
- **The runs that were still open are through.** All exit 0 but one: the gate part `source-readers` was red on `spread-calls.test.ts`, which found `Math.max(...strings)` in `encode.ts`. The list has one or two elements, so no answer was wrong; the call is a `reduce` now. Run again on the new head: type check, the test files of `packages/smt`, `analyze-class-objects`, the gate parts `static-steps` and `source-readers`, `record-tsir --check`. The result follows as a message to the reviewer.
- `analyze-lean-replay-real` is green with its recordings made again (13 of 13).
- **One more limit, from the review:** a claim can stay unconfirmed after the three rounds. `this.n = Math.abs(a) + a` with `__result !== 3` is false for `a = 1.5` only, and is not found.

### 2026-12-31T22:32Z · obj-O1 · review → done
- **Verdict.** Accepted at 86ffeebc4. No wrong answer found. The boxes above are ticked from the author's runs, the rows that I read, and my own comparison.
- **Read.** The whole diff at 2becb40fb, and the one line of code since (`encode.ts`: the bounds are never negative, so the number is the same).
- **Own comparison with Node, on 2becb40fb.** Classes made at random, 9 sets: 2,721 REFUTED, each false in Node with the object that is named, and 519 BOUNDED, for which no input in the bound broke the claim. 0 wrong. The judge of these answers was itself tried with swapped verdicts: 292 alarms on the first set.
- **Against main, first set.** No answer is lost or turned round; 26 that were unconfirmed are REFUTED now.
- **Limit found.** `Math.abs(a) + a`, false for `a = 1.5` only, stays unconfirmed. It is in the entry above.
- **Runs of the author on 86ffeebc4.** All 24 test files of `packages/smt`, 443 tests, each file by itself. The suites of cli and drt are left to the gate.
