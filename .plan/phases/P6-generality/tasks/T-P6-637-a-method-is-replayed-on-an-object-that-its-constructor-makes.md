---
id: T-P6-637
title: "`ts-lean analyze` asks the solver for the arguments of the constructor, so that a method is replayed"
phase: P6
lane: drt
status: claimed
owner: obj-O9
claimed_at: 2026-12-31T09:35Z
size: M
priority: normal
depends_on: [T-P6-628]
human_gate: null
touches:
  - "packages/front/src/export-names.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/export-names.test.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/probe.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/cli/test/a-method-is-replayed.test.ts"
  - "packages/cli/test/fixtures/analyze-members/**"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-778.md"
  - "vitest.config.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-778                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-637 — A method is replayed on an object that its constructor makes

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order, from the handoff of T-P6-628.

## Goal
A counterexample of a method or a get accessor is replayed in Node and in Lean, and is REFUTED when Node confirms it.

## Why
The solver gives the object of the call as a record of its fields. Only the constructor makes an object of the class, so since T-P6-628 `analyze` says `not replayed: the input is an object of the class …`, and every counterexample of a method stays unconfirmed. In principle the solver can be asked for the arguments of the constructor instead: the object that the constructor returns for them is the input, and one that no caller can have is never asked about.

```ts
export class Low {
  readonly n: number
  constructor(n: number) { this.n = n }
  add(x: number): number { return this.n + x }
}
```

## Read first
- The handoff of T-P6-628; EL-COMP-010 §7, "What Node cannot call"
- `notCallable` in `packages/cli/src/replay-target.ts`, `replayCounterexample` in `packages/smt/src/reify.ts`
- `MadeObject` in `packages/drt/src/run.ts` and EL-COMP-009 §8: the DRT already calls a member on an object that both sides make from the arguments of the constructor (T-P6-610)

## Instructions
1. Red first: the program above with a method and a get accessor; a constructor that refuses some arguments with a `throw`; one that changes what it is given (`this.n = Math.abs(n)`); a class whose constructor the encoder cannot read.
2. The input of the query is the arguments of the constructor. The object is what the encoding of the constructor returns, and a model for which it throws is no input.
3. The replay hands those arguments to the entry with `made`, on both sides. Never a record of fields.
4. Where the encoder cannot read the constructor, or the class has none that can be called, the answer stays `not replayed`.
5. BOUNDED must not become narrower without a word: an object that a method has changed after it was made is a value of the class too, and the constructor alone does not give it. Say in the spec and in the row what the answer covers, and decide whether BOUNDED still asks about every record.

## Acceptance criteria
- [ ] The programs of instruction 1: a counterexample is REFUTED with the arguments of the constructor in the row, and Lean agrees; red before the change
- [ ] No REFUTED for an object that the constructor cannot make
- [ ] No answer says more than it covers (instruction 5), with a row for a method that writes a field
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An object that needs a series of method calls to be reached.
- A parameter that is an object of a class with private fields.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T09:35Z · obj-O9 · claimed
- Branch `tsl/T-P6-637`, on main, on the coordinator's order. Nothing of it was on main or on a branch. Since it was filed, T-P6-648 finds the call that makes an object of a class where it is a parameter. First slice: the same search for the object that a method or a get accessor is called on, and Node calls the member on what that call makes; the solver is asked as before.
- Counted first: the scored parts of std-semver, tempo and zod have no method that is built (one constructor in zod), so it brings no verdict there.
