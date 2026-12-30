---
id: T-P6-677
title: "An enum of several members, one of them `1e999`, still counts as a change of some built-in object"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-30
size: S
priority: normal
depends_on: [T-P6-653]
human_gate: null
ccr: null
touches:
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/fixtures/panic-changed-built-in/given/input.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-677 — An enum with a number that the checker cannot write

> **Filed 2026-12-30 under PROTOCOL §16** (O5) by obj-O5. Found by the reviewer of 7db2d8c4a, the repair of T-P6-653 for the join of eight.

## Goal
A program with such an enum or such a tuple keeps the functions that it keeps with an ordinary number in the place of `1e999`.

## Why
The checker cannot write the type of a number that is no finite double. Since 7db2d8c4a `Source.typeAt` answers `number` for it, and `Source.partsOf` takes the parts of a union with the kinds in the place of its literals. Two forms stay, both on the safe side: more is refused than with `5`, and nothing is hidden.
- `enum E { A = 1e999, B = 2 }` with a value of the type `E`, also of `E | undefined` or with a text member: every function that reads a built-in is refused with TSL-E244. The kind of the literals of an enum is probably the enum itself, which holds the number again.
- `const t: [1e999, typeof Math] = …; (t[1] as any).abs = 1`: all users of a built-in are refused in place of the one that reads `Math.abs`.

## Instructions
1. Both forms as rows, with `5` beside `1e999`, red.
2. What such a value can be is asked without the type of the member. No failure of another kind may be taken for a number.
3. The rows in which such a number stands beside a real change stay refused.

4. A row for a mutant that lives on 7db2d8c4a: `partsOf` that answers only `number` and leaves out the other parts. `export const put = (o: 1e999 | typeof Math): void => { (o as any).abs = 1 }` tells the two apart: what reads `Math.abs` is refused, and with the mutant it is not.

## Acceptance criteria
- [x] Each form has the outcome that it has with `5`.
- [x] A mutant for each condition is killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T04:25Z · obj-O5 · claimed → review
- **Did:** `Source.partsOf` asks the members of an enum one by one (`#partsWithEnum` in `built-in-source.ts`) where the kind of a literal is the enum, which holds the number again. `undefined` beside the enum stays a part; `null` is left out, for nobody asks for it. A tuple is known by the fact `tuple`: its elements are not asked, so one that the checker cannot write does no harm.
- **Compared:** 76 programs with `5` and with `1e999` in the same place (enums with one, two, three members, with texts, merged, `const enum`, narrowed, as a key; tuples read, spread, destructured, as rest parameters; lists, maps, sets). Before, 21 of the first 40 differed; now six of all, and all six are the known limit.
- **Known limit, on the safe side:** an enum with such a number beside another type than `undefined` and `null` (`E | boolean`, `E | typeof Math`, `E | F`). The checker names no part of such a union alone, so every reader of a built-in is refused, as before. A row holds it.
- **The mutant that lived on 7db2d8c4a** (`only-number`) is killed by the row `1e999 | typeof Math`.
- **Mutants:** nine by hand on the new code. The check that the type is an enum did nothing and is out; the others are killed. That `undefined` stays a part is tested on `Source` itself: a function with a numeric enum is refused anyway (TSL-E114), so no program shows it.
- **Panic sweep:** the fixture has an enum with the number; `nonNullable` and `typeSymbol` are new pairs. The pairs `unionParts` of this fixture and `tupleElements` of `panic-classes` are gone, for no line of theirs is reached first there now.
- **Checks** on the main of 04:48: `changed-built-in`, `missing-answers`, `same-node-guard` and the four `lower-panic` files, 7 files, 1569 of 1569; `record-tsir --check` clean (514 recordings).
- **Whole suites:** in the gate. **Flakes:** none. **Baseline-only:** no.

### 2026-12-30T11:22Z · obj-O1-rev-430 · review → done (head f21b3914d)
- **Did:** read the change and ran it. Approved.
- **Acceptance:** the first two criteria are met. Whole suites: in the gate. `pnpm check` stays open (PROTOCOL §9.2).
- **Tree:** f21b3914d on main 3ef05d720.
- **Read:** the callers of `partsOf`. None asks for `null`: as a key it names nothing, and it has no prototype. A part of an enum gives the members of the whole enum, more than needed and on the safe side. The two pairs may leave the list of the panic sweep; the sweep is green without them.
- **Probes:** 22 programs of my own, each with `5` and with `1e999`: 20 equal. One is the named limit (`E | F`, every reader refused). One is a `const enum`, which TypeScript refuses itself (TS2477).
- **Commands:** 12 test files (`changed-built-in`, `missing-answers`, `same-node-guard`, `program-config`, the four `lower-panic` files, four guards of `tests/`): 1715 passed. The static steps passed (partial run).
- **By the author, not repeated by me:** the 76 pairs of programs, the nine mutants, `record-tsir --check`.
- **Not run by me:** whole suites, mutants.
- **Limits:** an enum with such a number beside another type than `undefined` and `null`: every reader of a built-in is refused, as before.
- **Found beside it, on main too:** a write through `globalThis[k]` where the type of `k` is a type parameter is not refused; it is named as an assumption (`a:realm.1.unshown`). It is T-P6-692, not of this change. (Corrected with the review of T-P6-692: the first text said that such a write changes nothing, as if it were silent.)
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** f21b3914d, and a move of it whose range-diff shows only "=".
