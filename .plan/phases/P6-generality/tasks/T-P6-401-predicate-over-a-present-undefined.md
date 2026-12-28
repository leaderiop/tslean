---
id: T-P6-401
title: "A type predicate that says an optional key is never a present `undefined` is believed: a spread of the value gives the earlier key in Lean and `undefined` in Node"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T15:03Z
size: S
priority: critical-path
depends_on: [T-P6-277]
human_gate: null
touches:
  - ".plan/OBJECTIVES.md"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/predicate-over-a-present-undefined.test.ts"
  - "packages/front/test/fixtures/predicate-over-a-present-undefined/**"
  - "packages/translate/test/predicate-over-a-present-undefined.test.ts"
  - "packages/translate/test/fixtures/predicate-over-a-present-undefined/**"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-444.md"
kpis: [TSL-S2]
adrs: []
evidence: ["commit 11810691d"]
ccr: CCR-EL-444
---

# T-P6-401 — a predicate over a key that may be `undefined`

> **Filed 2026-12-27 under PROTOCOL §6 step 5** by obj-O1-rev-277, from the review of T-P6-277. A false result, on `main` before T-P6-277 too.

## Goal
A value that a type predicate narrows from `{ k?: T | undefined }` to `{ k?: T }` is not read as one whose key is never a present `undefined`.

## Why
Under `exactOptionalPropertyTypes`:
```ts
type E = { readonly n?: number; readonly k: number }
type O = { readonly n?: number | undefined; readonly k: number }
interface Full { readonly n: number; readonly k: number }
function isE(x: O): x is E { return x.k === 1 }
//@ exact x
export function pred3(a: Full, x: O): Full { return isE(x) ? { ...a, ...x } : a }
```
`pred3({ n: 0, k: 0 }, { n: undefined, k: 1 })` is `{ n: undefined, k: 1 }` in Node and `{ n: 0, k: 1 }` in Lean. Measured with `runDrt` (seed 0x277, 80 cases): 8 divergences at 2c5ee0f3d, 7 with T-P6-277. The checker does not prove `isE`, and no assumption of the module says that it holds. The spread of an `O` is refused (`TSL-E216`); the predicate goes around that. A cast (`x as E`) does the same, and is recorded as an assumption (`a:cast.N`).

Since `tsir/0.19` the two types are two records, and the field of `O` has the marker `admitsUndefined`, so the front end can see the claim.

## Read first
- `packages/front/src/lower/claimed-results.ts`: `addsFieldsOnly`, `claimOfPredicate`: the comparison of two fields does not read the marker
- T-P6-262: the result of a module function that a predicate claims; EL-COMP-007 §6

## Instructions
1. Red first, against Node: the function above, the same through `filter` and `find` with the result spread, and a nested record.
2. A predicate that takes the marker from a field claims more than the model can check: refuse where the narrowed value is read for that difference, or record the assumption as for a cast. Say which, and why.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/predicate-over-a-present-undefined.test.ts packages/translate/test/predicate-over-a-present-undefined.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Out of scope
- A cast, which is an assumption already.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T15:03Z · obj-O1 · claimed (slice of O1)
- The way: only a read of which keys a value has can tell the two types apart, and each needs an exact value. So a name read at a type that takes the marker from a key of its declared type is not exact there. `claimed-results.ts` is not touched: no value it admits is exact. The dependency on T-P6-262 is dropped: a result such a function claims is not exact either.

### 2026-12-27T17:20Z · obj-O1 · claimed → review
- **The rule** (`claimedPresence`, `packages/front/src/ownership/exact.ts`): a name is read at a type that says of an optional key that it is absent or has a value, and its declared type admits a present `undefined` there (the marker `admitsUndefined`, or a field typed `unknown`). It is then not exact for a read of which keys it has, and `//@ exact` does not make it so. In a union the claim is judged against the record of the same tag. `JSON.stringify` does not ask: it leaves out both keys. It is a refusal and no assumption, because the value in the program breaks the claim, and because every use but the spread stays as it is.
- **The false theorems, proved by `rfl` in Lean on fcc25970b**: with `const x: O = { n: undefined, k: 1 }` and `isE(x) ? { ...a, ...x } : a`, `closed { n := 0, k := 0 } = { n := 0, k := 1 }`; Node gives `{ n: undefined, k: 1 }`. The same with the key typed `unknown`. Now `TSL-E305`, with the reason in the message.
- **Neighbours**: a parameter with `//@ exact`, an option, an assertion function, a choice, a conditional spread, a captured name, a union by tag, `string | O`, `Object.keys`, a renamed local, a function that returns the narrowed value, a nested record, `filter` and `find`: refused. A read of the field, the way back to `O`, a claim that the key is there, a test of the tag, an added key, a claimed variant whose own key has no marker, a claimed type with the marker: accepted, and each runs in Node and in Lean.
- **Lost**: a spread, or another read of the keys, of a name that a predicate narrows this way, also when the value has no such key at run time and when the parameter has `//@ exact`. No program of the fixtures is one.
- **Mutants**, by hand, fourteen: the rule off, the deep reading asks (in the rule, in the message), no message, the boundary admits, the string member kept, the kinds of the read type, `unknown`, the marker of the stored key, the marker of the read key, the same record, the tag, the name, the optional key: each fails one of the two tests.
- `compare-outputs.mjs --base 617eb984b` → `10 of 638 programs changed (outcome 0, TSIR 10, Lean 0); 2 new, 0 gone`: the note of `//@ exact`, which now says what it assumes of an optional key.
- Evidence: `npx tsc -p packages/tsconfig.json` → exit 0. 26 test files → 941 passed, 2 failed, none of this task: `name-capture` (repaired in c50f58257, below this commit now) and `vitest-projects` (d) (two lines that come with T-P6-352). `record-tsir.mjs --check` → current.

### 2026-12-27T19:05Z · obj-O1 · changes requested by obj-O1-rev-401, done → review
- **What was missing**: the narrowed type may leave the optional key out (`x is { k: 1 }` of `x: { n?: number; k: number }`). `const x: O = { n: 5, k: 1 }; isK1(x) ? t({ ...A, ...x }) : 0` is 5 in Node and was 9 in Lean, on c50f58257 and on f92cf3b67. Ten forms of it were wrong: the spread itself, of a name copied with and without a type, by a generic predicate, in a closure, of a choice, of a spread; `Object.keys`; `JSON.stringify` of the value and of a value that holds it.
- **Two more of the same cause, found here**: `const h: H = { o: { n: 5, k: 1 } }; isHK(h) ? f(h) : 0` with `f(o: { o: Wide })`, and `const g = h; f(g)` with `f(o: H)`: 5 in Node, 0 in Lean. The record inside is converted from the type it is read at.
- **The rule** (`keyClaim`): the stored record has a key that the read record lacks, or admits a present `undefined` where the read one does not. `JSON.stringify` asks the first, inside the value too. An exact local that lands in a place itself keeps its keys (`keepsItsKeys`), since the model converts it from the record it is stored as, and so does a local that is given nothing but that one (`const y = x`). Of a record inside it that holds only where the place is of the type the name is declared at.
- **The cleaner way**, a spread that takes the keys from the stored type, is not a small step: the type of the result, the sources of a `spreadMerge` and every pass that reads them come from the narrowed type. A line under O1 has it.
- **Right programs**: `isK1(x) ? f(x) : 0`, also at a wider record, by a second name, and as a result, stay accepted. `isE(x) ? f(x) : 0` at a wider record was refused and is accepted now. **Lost**: `let y = x; if (b) y = w; f(y)`, where `y` is given a second value, and the reads of keys that are refused above.
- **Tests**: the accepted functions have no finding (M5); a claim in the first and in the last member of a union (M3; the line that M3 changed is gone); the arms of a choice asked for the message (M7). 24 mutants by hand; each fails a test. Two reads of the module constants that no program needed are removed.
- `compare-outputs.mjs --base f92cf3b67` → `3 of 638 programs changed (outcome 3, TSIR 3, Lean 2)`: the two fixtures of this task, which got new functions, and `untagged-presence-test`, where `spreadAssigned`, refused before, has one finding more.
- Evidence: `npx tsc -p packages/tsconfig.json` → exit 0. 61 test files → 4977 passed, 3 failed, none of this task: `toVoid` and `toUnknown` of `wider-record-literals` and `front-hygiene` (`foreign-writes.ts`), which a16a6959638695214 repairs in the train. `record-tsir.mjs --check` → current.

### 2026-12-27T16:45Z · obj-O1-rev-401 · second look at 73a3b4249: approved
- First look, at f92cf3b67: `isK1(x) ? { ...a, ...x } : a`, with `x is { k: 1 }` of a `{ n?: number; k: number }` that has `n`, gave the `n` of `a` in Lean and that of `x` in Node. It was so before the task. Each form of it is refused now.
- `keepsItsKeys` and `renamedValue`: 38 functions of my own, in Node and in real Lean, with chains of names, closures, loops, a second predicate, options, wider places, lists and records inside. No accepted one gives a wrong value; six that f92cf3b67 accepted and gave a wrong value for are refused. Twelve functions for `JSON.stringify`: none is accepted at a claimed type.
- One more right program is lost than the entry above names: `const y = b ? x : x; f(y)`, a name given a choice.
- Mutants of my own: 12 on the new rules, each caught.
- Deferred: `pnpm check` (§9.2).

### 2026-12-27T18:05Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches` += `.plan/OBJECTIVES.md`: the line under O1 on a spread after `isK1(x)`, which the task adds.

### 2026-12-28T01:08Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O1-rev-401, in the entry above. It lands with the first train of O1, whose commits I replayed on T-P6-451 (`git range-diff`: nothing lost). The evidence names the commits of the branch.
- Green on the train: typecheck, 53 goldens and 158 corpus files identical, the digest of the corpus unchanged, `tests/drt-mutation-post-state.test.ts`, `unsound-programs`, `false-theorems`. The gate follows.
