---
id: T-P6-628
title: "`ts-lean analyze` calls a counterexample of a method a fault of ts-lean"
phase: P6
lane: drt
status: done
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
- [x] the program above: no line says "fault of ts-lean" or "is not a function"; red before the change
- [x] a constructor and a static method of the program are replayed in Node and in Lean, or the handoff says why not
- [x] a real harness fault is still called one (the rows of `analyze-lean-replay.test.ts` pass unchanged)
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Objects from the solver that a constructor makes.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T15:44Z · obj-O6 · todo → claimed
- Claimed before T-P6-610 is done, on the coordinator's word. Branch `tsl/T-P6-628`, on 95476574d of `tsl/T-P6-610`; it lands after it.

### 2026-12-29T16:17Z · obj-O6 · claimed → review
- Did: the replay target has a question `unable`, which `replayCounterexample` asks once before the first attempt (`packages/smt/src/replay-target.ts`, `reify.ts`). `notCallable` in `packages/cli/src/replay-target.ts` answers it: a method or a get accessor, a declaration that is not exported (or whose class is not), and one with a parameter that is a function. Then nothing runs, no other model is asked for and there is no finding; the row and the line of the comparison say why and what to do. A function inside a record of the input is `not replayed` too, not an "encoder bug". Spec 010 §7, CCR-EL-634.
- Acceptance: the fixture `analyze-members` on the old code said "is not a function" with four findings, "This is a fault of ts-lean" and "encoder bug: … no default for an unbound fn input"; now none of these is said. Static methods are replayed in Node and in Lean and agree. The constructor has no counterexample: `analyze` plans no query for it (its result is no number, and `//@ ensures` does not attach to a constructor). The existing rows of `analyze-lean-replay.test.ts` are unchanged.
  - `npx vitest run` on 11 test files (analyze, replay, smt-differential, clock-reads, drt-blind-spots, reify, check-plan): exit 0, 593 passed
  - `npx tsc -p packages/tsconfig.json --noEmit`, `check-front-hygiene.mjs`, `record-tsir.mjs --check`: exit 0
  - `spec-changes.mjs --check`: exit 1, only for rows of `spec/CHANGES.md` that the landing makes
  - `pnpm check`: not run (deferred, §9.2)
- Tree: 9d19e32a5648be03d588a4b61e083f3c8c56aa0e (e2b8a9659); base 95476574d of T-P6-610
- Baseline-only: no
- Probes: 21 mutants by hand, 18 killed at first. Two that lived got rows (`Low.of`, `Low.from`) and are killed. The third was in a branch that nobody used, a bare `{ refused }`: the branch is gone, and a mutant of the line in its place is killed.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: e2b8a9659
- Deviations: 1. Instruction 4: the option `inputs` goes. It had no effect: `openReplayTarget` tested `"refused" in found`, which is true of every entry of the table, and so replaced each entry by one read from the TSIR (since T-RUN-03). That is repaired, with a row on `readsClock`. The question above now keeps a counterexample away from the entries with `made` and `callbacks`; the reviewer of T-P6-610 agreed and asked for the two cases that have rows (a function as a parameter, a static method that looks like a method). 2. `packages/translate/src` is in `touches` and was not needed.
- Open: the repair of the entry moves no verdict in the programs I tried: four functions that read the clock are `unknown` before and after, because the encoder has no `Date.now`. Can the solver be asked for the arguments of the constructor instead? For a class whose constructor the encoder can read, in principle yes: ask for its arguments, and take the object that it returns as the input. That needs calls of constructors in the encoder, and the object must also be one that no other method has changed. Not built, and no task filed.
- Next: a static method whose first parameter is named `self` and has the type of its class is not replayed, since the TSIR does not tell it from a method.

### 2026-12-29T16:32Z · obj-O6 · review → review (the repair that a868d9042a7000864 asked for)
- The fault: `notCallable` read `fn.exported`, which says only whether the declaration itself begins with `export`. Confirmed counterexamples of `export { f }` were lost, with a false reason.
- Did: the question before the run is only about inputs that a model has no value for (`noValue`: the object of a member, a function). Whether the module exports the declaration is Node's to say: the call is tried, and `not-callable` of a declaration that does not say `export` itself is the new answer `absent` of the port, which is `not replayed` without a finding and ends the attempts. Of one that says `export` it is still a fault, and a module that does not load is still a failure.
- Correction of the entry above: that a table entry is used as it is does move verdicts. `export default function` and the instance of a generic function were "is not a function … fault of ts-lean" and are REFUTED now, and Lean agrees. Both have a row.
- Rows (`exports.ts`, `kept.ts` of the fixture): `export { f }` of a function, a constant and a class with a static method, a default function, the instance of a generic function and a static method of a class that only `export default` names are REFUTED; `export { f as g }` and declarations that are not exported are `not replayed`. The three programs of the reviewer say the same.
- Acceptance: `npx vitest run` on 10 test files: exit 0, 326 passed; after it one more assertion in `analyze-lean-replay.test.ts`, whose rows of this task pass. `tsc`, `record-tsir.mjs --check`: exit 0
- Tree: 5b98d41bc1972720211afb5bf8c4d52986c8e6ef (3d3a71ddd)
- Probes: 10 mutants by hand of the new lines; 9 killed, and the tenth (any failure of the runner counts as `absent`) after a row for a module that does not load.
- Open: T-P6-637 (the arguments of the constructor) and T-P6-639 (an optional parameter or a tuple that is not read is still called an encoder bug) are filed. One limit, older than this task: `export { g as f }` beside an own `f` that is not exported makes Node run `g` for `f`.

### 2026-12-29T16:39Z · obj-O1-rev-430 · review → done (head c5e19454d)
- **Did:** read the repair 1def405b6..c5e19454d whole; the rest was read at 1def405b6. The fault that I sent back is gone: before the run only the inputs are asked about, and Node says whether the module has the function.
- **Acceptance:** the first four boxes are met. `pnpm check` is deferred to the sentinel (§9.2).
- **Tree:** c5e19454d, on 95476574d of T-P6-610; it lands after that task.
- **Probes:** three programs of my own through `analyze`. `listed`, `late`, `Listed.less` (named in a list), `byDefault`, `use__str` and a static method are REFUTED again, and Lean agrees; `renamed`, `hidden` and `h` beside `export { k as h }` with a number `k` are not replayed; `Hid.get` and a function as a parameter have the reason of the input.
- **Mutants:** one by hand, `absent` also for a declaration that says `export` itself: killed by the new row. The author's ten were not run again.
- **Commands:** `npx tsc -p packages/tsconfig.json` exit 0; `replay-rules.test.ts` 64 of 64; the rows of this task in `analyze-lean-replay.test.ts` and `replay-rules.test.ts` 7 of 7.
- **Not run by me:** the other rows of `analyze-lean-replay.test.ts`, the author's other eight files, `record-tsir.mjs --check`, the gate, a full check.
- **Limits:** `export { g as f }` beside an own `f` that is not exported: Node runs `g` for `f`. By my program the report then says "encoder bug" and "translation divergence", and neither is true. A violation that `g` has and `f` has not could confirm a counterexample of `f`. It is older than this task, which does not make it worse; it needs a task of its own and a sentence in EL-COMP-010 §7. Also open: T-P6-637, T-P6-639.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move in which range-diff shows only "=".
