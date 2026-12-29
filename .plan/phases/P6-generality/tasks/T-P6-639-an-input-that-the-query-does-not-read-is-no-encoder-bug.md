---
id: T-P6-639
title: "`ts-lean analyze` says \"encoder bug\" of an optional parameter or a tuple that the function does not read"
phase: P6
lane: drt
status: done
owner: obj-O6
claimed_at: 2026-12-29T16:56Z
size: S
priority: normal
depends_on: [T-P6-628, T-P6-643]
human_gate: null
touches:
  - "packages/cli/src/replay-target.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/fixtures/analyze-members/**"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-642.md"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-642
---

# T-P6-639 — An input that the query does not read is no encoder bug

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order. Found by a868d9042a7000864 in the review of T-P6-628; it is older than that task.

## Goal
A counterexample of a function with a parameter that the function does not read is replayed, whatever the type of that parameter is; where replay can make no value of the type, the row says that and blames nobody.

## Why
```ts
export const opt = (x: number, y?: number): number => x - 1
export const pair = (f: readonly [(x: number) => number, number], x: number): number => x - 1
```

```
opt   unconfirmed model — not a confirmed bug (encoder bug: reify opt/y: no default for an unbound option input)
pair  unconfirmed model — not a confirmed bug (encoder bug: reify pair/f: no default for an unbound tuple input)
```

The model leaves such a parameter out, and `defaultOf` (`packages/smt/src/reify.ts`) has a value for a number, a text, a list and a record only. For any other type it throws an `EncoderBug`. Nothing is wrong with the encoder, and the counterexample of `opt` is real: it is lost.

## Instructions
1. Red first: the two functions above; an option that is `null`, `undefined` or both; a tuple of numbers; a union of literals and a union of records; a `Map`, a `Set` and a `Date`; each as a parameter and inside a record.
2. Give each type for which there is a simplest value that value (`undefined` or `null` for an option, by what it admits; the default of each member for a tuple; the first member of a union). A value is made only where it is certain that it has the type.
3. Where there is none (a function, a type that ts-lean does not know), `not replayed: <why>`, as T-P6-628 does for a function in a record.
4. What is left of `EncoderBug` in `defaultOf` is only what cannot happen. Say why in the handoff.

## Acceptance criteria
- [x] The programs of instruction 1: REFUTED with Lean in agreement where a value exists, else `not replayed`; no line says "encoder bug"; red before the change
- [x] A parameter that the model does bind is never given a default
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Types that the encoder does not read (they make an answer `unknown`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T16:56Z · obj-O6 · todo → claimed
- Claimed. Branch `tsl/T-P6-639` on T-P6-643, which changes the same test and fixture; it lands after it. `CCR-EL-642` is reserved.

### 2026-12-29T17:22Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/cli/src/replay-target.ts`: an optional function is a parameter that can be left out, and `noValue` there refused it.

### 2026-12-29T17:35Z · obj-O6 · claimed → review
- Did: `defaultOf` (`packages/smt/src/reify.ts`) has the simplest value of every type that has one: `undefined` or `null` for an option, each member of a tuple, an empty map, set and dictionary, the first member of a union that has a value, a record without its optional fields. A type that holds itself on every path, a function and a type that ts-lean does not know give `not replayed: <why>`. In `replay-target.ts` an optional function is left out; a function that has to be there is `not replayed`, as before.
- Instruction 4: no `EncoderBug` is left in `defaultOf`. A type without a value is no fault of the encoder.
- Acceptance: `npx tsc -p packages/tsconfig.json --noEmit` exit 0. `npx vitest run packages/smt/test packages/cli/test/analyze-lean-replay.test.ts packages/cli/test/analyze.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0, 25 files, 512 tests. `record-tsir --check` exit 0. The rows of `unread.ts` said "encoder bug" before.
- Tree: commit cccc42da5dc44c23e221196235140652045c6d32, on T-P6-643
- Baseline-only: no
- Probes: 16 hand mutants, 15 killed. One lives: `firstOf` throws on an error that is no `NotReplayed`. Only a fault of ts-lean itself could reach that line.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry
- Deviations: a `Date` that is not read stays "outside the model", for the replay's copy of the inputs erases it; the row says so and blames nobody.
- Open: a record type of another module is "a type that the module does not declare", because the analyzer reads one module at a time.
- Next: lands after T-P6-643.

### 2026-12-29T18:08Z · obj-O6 · note (review of a868d9042a7000864)
- A value of the type `{}` is named so, no longer by its library name; a row in `reify.test.ts`. EL-COMP-010 §7 names the limit that the review found: a parameter whose type is a class is made from its fields, also where its constructor refuses them. Rebased on T-P6-643. `reify` and `analyze-lean-replay`: exit 0.

### 2026-12-29T18:11Z · obj-O1-rev-430 · review → done (head c0d15f199)
- **Did:** read the whole change; the second head names `{}` as it is written and says the limit below in EL-COMP-010 §7.
- **Acceptance:** all boxes but `pnpm check` are met.
- **Tree:** /home/yopu/Project/Perso/tsl-O1-rev-448, detached.
- **Probes:** an option, a union with null, bigint, `object`, a class with fields, a string enum, a generic record: each gets a value or REFUTED. An interface with a method and `{}`: "not replayed". No line says "encoder bug".
- **Mutants:** 5 of 5 found (an optional field kept, no check for a cycle, null in both places, a plain Map, the last reason for the first).
- **Commands:** `reify`, `analyze` and `analyze-lean-replay` 125 of 125 on aa53593c5; `reify` again on this head. Static steps as in T-P6-643.
- **Not run by me:** `pnpm check`, macOS, Windows.
- **Limits:** a parameter whose type is a class is made from its fields, also where its constructor refuses them, so a counterexample can be confirmed with an object that no constructor makes. Main has this as well; it needs a critical-path task of its own.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move whose range-diff shows only "=".
