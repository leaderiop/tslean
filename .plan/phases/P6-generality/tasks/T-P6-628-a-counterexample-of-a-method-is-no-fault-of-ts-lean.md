---
id: T-P6-628
title: "`ts-lean analyze` calls a counterexample of a method a fault of ts-lean"
phase: P6
lane: drt
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T15:44Z
size: S
priority: normal
depends_on: [T-P6-610]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/fixtures/analyze-members/**"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/test/replay-rules.test.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/recorded/**"
  - "spec/changes/CCR-EL-634.md"
  - "spec/components/010-smt-analyzer.md"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-628 — A counterexample of a method is replayed, or the report says why not

> **Filed 2026-12-29 under PROTOCOL §16** (O9) by obj-O6, on the coordinator's word, found in T-P6-610. It is older than that task: T-P6-313 without it says the same.

## Goal
`ts-lean analyze` says of a counterexample of a method or a get accessor what is true: that it was confirmed in Node and in Lean, or that no caller can be made for it.

## Why
The solver gives the object of the call as a record of fields, and Node has no function to call with one. So the replay looks for an export `Low.add`, and the report puts the failure on ts-lean:

```ts
export class Low {
  readonly n: number
  constructor(n: number) { this.n = n }
  /** @ensures result > 0 */
  add(x: number): number { return this.n + x }
}
```

```
a.ts Low.add  unconfirmed model — not a confirmed bug (replay failed: export "Low.add" is not a function) [no-fail]  input {self: {n: Infinity}, x: NaN}
harness finding: node runner: export "Low.add" is not a function
analyze:   1 (a.ts Low.add): the answer of Lean could not be judged. This is a fault of ts-lean: the lines `harness` above say what came.
```

Nothing is broken there, and the user is sent to look for a fault that does not exist. It also hands out a replay command, `ts-lean drt --only`, that does not run this input.

## Read first
- `corpusFunctions` in `packages/cli/src/pipeline/drt-corpus.ts`: `inputs: "given"`; `exportOf` in `packages/drt/src/tsrunner.ts`
- EL-COMP-009 §8 (how a member runs, T-P6-610)

## Instructions
1. Red first, with the program above, a get accessor, a static method and a constructor.
2. A record is a value of the class only when the constructor makes it. Do not call the method on a bag of fields: a confirmed counterexample would then speak of an object that no caller has.
3. The least that is right: the replay does not start for such a member, the verdict stays unconfirmed, and the line says that the input is an object which the replay cannot make, with no word of a fault and no replay command. Whether arguments of the constructor can be asked of the solver instead is a question to answer in the handoff, not to build here.
4. Without `inputs: "given"` in `analyze.ts` nothing goes red today (T-P6-610, a mistake by hand that stays alive). A row of this task finds it, or the option goes.

## Acceptance criteria
- [ ] the program above: no line says "fault of ts-lean" or "is not a function"; red before the change
- [ ] a constructor and a static method of the program are replayed in Node and in Lean, or the handoff says why not
- [ ] a real harness fault is still called one (the rows of `analyze-lean-replay.test.ts` pass unchanged)
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Objects from the solver that a constructor makes.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T15:44Z · obj-O6 · todo → claimed
- Claimed before T-P6-610 is done, on the coordinator's word. Branch `tsl/T-P6-628`, on 95476574d of `tsl/T-P6-610`; it lands after it.
