---
id: T-P6-782
title: "`ts-lean analyze` asks the solver for the arguments of a constructor that computes its fields"
phase: P6
lane: drt
status: claimed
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
- [ ] `Far.above` is REFUTED with `new Far(0)` or `new Far(NaN)`, both false in Node, `Far.nonZero` (`__result !== 0`) with a zero, and `Flag.falseOk` with `new Flag(0)`, and Lean agrees: `npx vitest run packages/cli/test/analyze-lean-replay-real.test.ts` → exit 0, red before the change
- [ ] No REFUTED for an object that the constructor cannot make: `Far.value` (`!(__result < 0)`) and a constructor that throws have a row each.
      The claim was `__result >= 0` when the task was filed, which is false: `new Far(NaN).value()` is NaN, and `NaN >= 0` is false in Node. REFUTED is right for it.
- [ ] `Math.abs` of the encoder gives what Node gives for NaN, both zeros, both infinities, fractions, the safe integers at both ends and beyond them
- [ ] No answer says more than it covers (instruction 5)
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An object that needs a series of method calls to be reached.
- An object that only a static method makes (`Given.of`) compared with Lean.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T14:14Z · obj-O9 · claimed
- Branch `tsl/T-P6-782`, on main with T-P6-637, on the coordinator's order. No task in work names a file of `packages/smt/src`, and no branch has this number.
- Taken along, from the review of T-P6-637: the reason in the row when Node cannot load the module, and what `calledAs` says when only the number of arguments differs.
