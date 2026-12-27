---
id: T-P6-430
title: 'A thrown `Record<string, V>` is a `Map` in Lean: `throw { a: 1 }` and `throw new Map([["a", 1]])` are proved to throw the same value'
phase: P6
lane: translate
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T21:21Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "lean/TsLean/Oracle.lean"
  - "packages/translate/src/codec.ts"
  - "packages/translate/test/thrown-dictionary.test.ts"
  - "packages/translate/test/fixtures/thrown-dictionary/**"
  - "packages/cli/test/drt-thrown-dictionary.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value-cases.ts"
  - "packages/tsir/test/value.golden.json"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Tests/Value.lean"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-467
---

# T-P6-430 — A thrown dictionary is written as a `Map`

> **Filed 2026-12-27T21:03Z under PROTOCOL §16** by obj-O1, from a line under O1 ("Found on the way", program `mp` of the reviewer of T-P6-305). Silent: an edge of T-P6-316.

## Goal
A value thrown under the opaque carrier says whether it is a plain object or a `Map`.

## Why
```ts
export function dict(n: number): number { const r: Record<string, number> = { a: 1 }; if (n > 0) throw r; return 0 }
export function map(n: number): number { const r = new Map<string, number>([["a", 1]]); if (n > 0) throw r; return 0 }
```
Both are accepted. Proved on the emitted text, on beeb03bc8 (axioms: `propext` only):
```lean
theorem same : dict (.int 1) = map (.int 1) := by rfl
theorem dictThrowsMap : (dict (.int 1)).run =
  some (.error (.thrown (.mapV [(.str (TsLean.JsString.ofUtf16 "a"), .int 1)]))) := by rfl
```
In Node `dict(1)` throws the plain object `{ a: 1 }`, and `e instanceof Map` is `false`. Under the opaque carrier no type says which of the two it is. EL-COMP-009 §7.3 says that the encoding is the value, so that two different values are two thrown values, and `ValueCodec.encodeUntyped` writes a plain object as `{rec}` and a `Map` as `{map}`. Lean writes both by `Oracle.encMap`.

The other way round: `throw [{ a: 1 }]` of a `Record<string, number>[]` and of a `{ a: number }[]` throw the same data in Node, and are two values in Lean (`mapV` and `recV`).

The differential test reports the difference (27 of 60 cases of program `mp`), so the gate is not wrong. A program of its own cannot see it today: a caught value may only be thrown again (TSL-E101), and two thrown types in one function are refused (TSL-E240).

## Read first
- `packages/translate/src/codec.ts`: the encoder of the form `map`, and the mode `structural`
- `lean/TsLean/Oracle.lean`: `encMap`
- `packages/tsir/src/value.ts`: `encodeUntyped`; spec 009 §7.3 and §7.4

## Instructions
1. Red first: the two theorems above in real Lean, and the program in the differential test.
2. The structural encoder writes a `map` marked `plain` as a record of its own entries, in the order of [[OwnPropertyKeys]], at every depth (in a list, a tuple, a field, an option, a union, a `Map`). The typed encoder keeps `{map}`: there the type says which one it is.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/thrown-dictionary.test.ts packages/cli/test/drt-thrown-dictionary.test.ts` → exit 0, red before
- [ ] `dict (.int 1) ≠ map (.int 1)` is proved, and no case of the differential test diverges on either
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The names of `recV` are Lean `String`s, which cannot hold a lone surrogate; a key of a dictionary can. `unitsToString` would make another name of it, which is false again.
- Does a reader of thrown values (the DRT comparator, `analyze`) take the `{map}` of a dictionary today? Look before you change it.

## Out of scope
- Two fractions are one thrown value (`frac`), and the order of the keys of a declared record: EL-COMP-009 §7.4 and ADR-EL-008 state them.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:21Z · obj-O1 · claim, with a plan amendment (PROTOCOL §6.3)
- A key of a dictionary may hold a lone surrogate, which no Lean `String` holds, so the value needs a form for it: `touches` takes `Value.lean` and `value.ts` with their golden cases. The differential test is in `packages/cli/test`, where the others that build an oracle are.
- Four files are shared with claimed tasks: `codec.ts` and `value.ts` with T-P6-382 and T-P6-412, `Oracle.lean` with T-P6-412, `Value.lean` with T-P6-419. Each change here is a few lines in other places of them; who lands second rebases.
