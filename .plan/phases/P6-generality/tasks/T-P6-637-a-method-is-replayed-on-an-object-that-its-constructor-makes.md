---
id: T-P6-637
title: "`ts-lean analyze` replays a method on an object that a call of its class makes"
phase: P6
lane: drt
status: done
owner: obj-O9
claimed_at: 2026-12-31T09:35Z
size: M
priority: normal
depends_on: [T-P6-628]
human_gate: null
touches:
  - "packages/front/src/export-names.ts"
  - "packages/front/test/export-names.test.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/analyze-lean-replay-real.test.ts"
  - "packages/cli/test/support/lean-replay.ts"
  - "packages/cli/test/fixtures/analyze-members/**"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-778.md"
  - "packages/drt/src/run.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-778                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-637 — A method is replayed on an object that its constructor makes

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order, from the handoff of T-P6-628.
>
> **Narrowed 2026-12-31** by obj-O9 on the coordinator's order. This task covers a constructor that stores its arguments: `analyze` looks for the call that
> makes the object, and does not ask the solver for the arguments. A counterexample of a method on a field that the constructor computes
> (`this.n = Math.abs(n)`, `this.ok = n > 0`) still answers `unconfirmed`. T-P6-782 takes that, with instruction 2 below.

## Goal
A counterexample of a method or a get accessor is replayed in Node and in Lean, and is REFUTED when Node confirms it, for a class whose constructor stores its arguments.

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
2. (T-P6-782) The input of the query is the arguments of the constructor. The object is what the encoding of the constructor returns, and a model for which it throws is no input.
3. The replay hands those arguments to the entry with `made`, on both sides. Never a record of fields.
4. Where the encoder cannot read the constructor, or the class has none that can be called, the answer stays `not replayed`.
5. BOUNDED must not become narrower without a word: an object that a method has changed after it was made is a value of the class too, and the constructor alone does not give it. Say in the spec and in the row what the answer covers, and decide whether BOUNDED still asks about every record.

## Acceptance criteria
- [x] A constructor that stores its arguments (`Low` above, a method and a get accessor; one that refuses some arguments with a `throw`): a counterexample is REFUTED with the arguments of the constructor in the row, and Lean agrees; red before the change. A constructor that computes a field: T-P6-782
- [x] No REFUTED for an object that the constructor cannot make
- [x] No answer says more than it covers (instruction 5), with a row for a method that writes a field
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An object that needs a series of method calls to be reached.
- A parameter that is an object of a class with private fields.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T09:35Z · obj-O9 · claimed
- Branch `tsl/T-P6-637`, on main, on the coordinator's order. Nothing of it was on main or on a branch. Since it was filed, T-P6-648 finds the call that makes an object of a class where it is a parameter. First slice: the same search for the object that a method or a get accessor is called on, and Node calls the member on what that call makes; the solver is asked as before.
- Counted first: the scored parts of std-semver, tempo and zod have no method that is built (one constructor in zod), so it brings no verdict there.

### 2026-12-31T12:30Z · obj-O9 · claimed → review (first slice)
- Did: a counterexample of a method or a get accessor is replayed on an object that a call of its class makes, by the search of T-P6-648. Node calls the member on it. Lean's entry takes the arguments of the constructor (`made`), so both sides make the object from them. EL-COMP-010 §7.
- Not as the task planned: the solver is asked as before, for the fields. Since T-P6-648 the call can be looked for, which needs no change in `packages/smt`.
- How a member is told apart: `callableMembers` of the front end has the instance members too, as `C#m` (no private, no protected one). So a static method whose first parameter is named `self` is now replayed as well.
- Left out, by name:
  1. A constructor that computes its fields: `Far.above` is false for `new Far(0)` and stays `unconfirmed`, since the arguments that are tried come from the fields of the model. This is why the first criterion is open. It needs the solver to be asked for the arguments.
  2. An object that a static method makes (`Given.of`): REFUTED by Node alone, and the row says that Lean was not asked.
  3. A private or a protected member: not replayed, with the reason.
  4. A method that writes a field: the front end refuses its class (`TSL-E121`), so there is no answer about it.
- `BOUNDED` still asks about every record of fields, also one that no call makes. The spec says so.
- Brings no verdict in std-semver, tempo and zod: they have no built method, one constructor in zod.
- Acceptance at 63acbdc58: rows 131 of 131 (`analyze-lean-replay`, `analyze-lean-replay-real`, `analyze-class-objects`, `export-names`, `stopped-worker`); the front files of PROTOCOL §7 (`construct-coverage`, `deep-types-cost`, `lower-panic*`) 591 of 591; gate parts `static-steps`, `source-readers`, `source-rows`, `guards`, then `check-gate-readers --any --since 0` and `record-tsir --check`: 0; 16 mutants by hand, all killed. Output: `.tmp/rest637c.txt` and `.tmp/mutants-637-final.txt` in the worktree `tsl-T-P6-740`
- Baseline-only: no; `pnpm check` is the sentinel's
- Not run: the whole cli, drt and front suites
- Rebased on ca47976f7, with T-P6-777 in it. There `analyze-lean-replay` was split: my rows stand in `analyze-lean-replay-real.test.ts`, which has its own list of recordings now; one recording is new
- Evidence: `packages/cli/test/analyze-lean-replay-real.test.ts` (five rows of T-P6-637 and T-P6-628), `packages/front/test/export-names.test.ts`
- Open: the first criterion, see 1 (narrowed in the next entry)

### 2026-12-31T12:35Z · obj-O9 · narrowed (coordinator's order)
- The first criterion covers constructors that store their arguments. Computed fields, and the solver asked for the arguments, are T-P6-782.
- With that the first criterion is met: `Kept.value`, `Kept.read`, `Never.above` in `analyze-lean-replay-real.test.ts`. No code has changed since 63acbdc58.

### 2026-12-31T12:35Z · obj-O1-rev-262 · review → done
- **Approved:** 45a8d2f94; the code is 63acbdc58, only this file differs.
- **Kind of change:** wide (PROTOCOL §9.2): `callableMembers` of the front end has more names, and `analyze` and the DRT runner read it. **Open when I write this:** the whole suites of cli, drt and front on the joined head; nobody has run them on this change. The landing merges only when they are green.
- **Read:** the changes in `class-objects.ts`, `replay-target.ts`, `run.ts`, `tsrunner.ts` and `export-names.ts`, the spec text, the rows and their fixture.
- **By me, `analyze` on 17 classes of my own at 38bf3104f (same code):** 11 methods REFUTED. I checked each call against the source by hand and each breaks its claim; Lean agrees. None of the 9 methods whose claim holds for every object that can be made is REFUTED: 2 are BOUNDED, 7 `unconfirmed`. Among them are constructors that throw, one with a `requires`, a literal type and one that changes its argument. A static and an instance member of one class are kept apart, and so is a static method with first parameter `self`.
- **What it does not find:** a false claim about a field that the constructor computes stays `unconfirmed` (`Far.above` for `new Far(0)`, my `Flag.falseOk` for `new Flag(0)`): a missing answer, not a wrong one. T-P6-782 takes it; the first criterion was narrowed on the coordinator's order (780938940).
- **By the author, read in the output files:** 131 of 131 rows, 591 of 591 front tests, 16 of 16 mutants killed, the gate parts and the recordings check with exit 0, all on 63acbdc58.
- **Two remarks on wording, for T-P6-782:** where Node cannot load the module, the row says that none of the calls that were tried gives the object. And by reading, not by a run: `calledAs` seems to say that the constructor did not make the object also when only the number of arguments differs.
