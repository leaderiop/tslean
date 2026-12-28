---
id: T-P6-298
title: "Records with no tag do not say which optional field may hold `undefined`: a key of one union is lost at another, and an exact optional field is refused where it could flow"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T17:46Z
size: S
priority: critical-path
depends_on: [T-P6-277, T-P6-297]
human_gate: null
touches:
  - "fixtures/README.md"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/fixtures/marked-optional-at-open-union/**"
  - "packages/front/test/marked-optional-at-open-union.test.ts"
  - "packages/front/test/nil-key-at-open-union.test.ts"
  - "packages/translate/test/callback-built-list.test.ts"
  - "packages/translate/test/fixtures/callback-built-list/externals.ts"
  - "packages/translate/test/fixtures/callback-built-list/input.ts"
  - "packages/translate/test/fixtures/callback-built-list/refused.ts"
  - "packages/translate/test/fixtures/marked-optional-at-open-union/**"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/translate/test/fixtures/unsound-programs/src/s03.ts"
  - "packages/translate/test/marked-optional-at-open-union.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
  - "spec/changes/CCR-EL-453.md"
kpis: [TSL-S2, TSL-C3]
adrs: []
evidence: ["commit 9a805de39"]
ccr: CCR-EL-453
---

# T-P6-298 — which optional field of an open record may hold `undefined`

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf192-impl-T-P6-297. The rule of T-P6-297 is right without this; it is wider than it must be, and one flow from outside passes it.

## Goal
The open record of a union of records with no tag tells a field that is there only with a value from one that may be there and `undefined`.

## Why
The TSIR has one field for `c?: string` under `exactOptionalPropertyTypes` and for `c?: string | undefined` (or any optional field with that flag off), and `mapUntaggedRecords` gives a field that one member requires and another leaves out the same form too. T-P6-277 adds the marker that tells them apart. Without it:

1. Wrong value, for an argument from outside the verified code only:
```ts
type V = { readonly a: number; readonly c?: string | undefined } | { readonly b: string }
type Three = { readonly a: number } | { readonly b: string } | { readonly c: string }
export function hasC(v: V): boolean { const t: Three = v; return "c" in t }   // hasC({ a: 0, c: undefined }): Node true, Lean false
```
`V` and `Three` are one record, so there is no flow to refuse. The reliance `a:realm.6.hasC.1` says that a value typed as a member without `c` holds no `c`, and this well-typed value does. No verified caller can build it (T-P6-297).

2. Refused, and need not be (`TSL-E305`, T-P6-297): `const w: { a: number; b?: string } = { a: 0 }; const u: { a: number } | { b: string } = w` under `exactOptionalPropertyTypes`, and `{ a: 0, c: s }` with `s: string | undefined` at `V`, whose `"c" in v` is refused anyway.

## Read first
- `packages/front/src/ownership/exact.ts`: `nilKey`, `mayHoldNil`, `mayHoldNilKey`
- `packages/front/src/types/map-type.ts`: `mapUntaggedRecords`; T-P6-277 and its marker; T-P6-297

## Instructions
1. Red first, with both optional flags on and off: the function of 1 against Node, and the flows of 2.
2. With the marker, a slot of the open record that is not marked holds a key only with a value, and only a source that is not marked may flow into it. A marked slot takes any. `V` and `Three` are then two records.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/marked-optional-at-open-union.test.ts packages/translate/test/marked-optional-at-open-union.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2), not run

## Out of scope
- The marker itself (T-P6-277).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T17:46Z · obj-O1 · claimed (slice of O1)
- Found red first, and with no value from outside: `function is(x: LL): x is U` of `LL = { a?: number; b?: string | undefined }` and `U = { a: number } | { b: string }`; `is(x) ? hasB(x) : false` of `{ a: 0, b: undefined }` is `false` in Lean and `true` in Node. So is `[x].filter(is)`.
- The way: the marker of T-P6-277 is believed for a key that nothing in the program claims (a cast, a type predicate, the parameter of a method); a flow is refused where the slot of the open record does not say what the key may hold.

### 2026-12-27T19:53Z · obj-O1 · done → review (CCR-EL-453)
- **Base**: `tsl/O1-298-on-303`, on T-P6-303 (approved, 8f7457106).
- **The rule** (`packages/front/src/ownership/exact.ts`): a flow into a union of records with no tag loses a key where the field may hold `undefined` and the slot does not say so (the marker of T-P6-277). An optional field of an exact record that is not marked is believed: a key that is there has a value. It is not believed where the program claims that key name of a value: a cast, a type predicate (also of `filter` and `find`), a method parameter. A value that a predicate narrows to such a union is refused where it is read.
- **False before**: `hasC(v: V)` of this task, from outside; and with no outside caller `isE(x) ? hasE(x) : false` for `const x: LL = { a: 0, e: undefined }`, true in Node and false in Lean, also through `xs.filter(isE)` and `xs.find(isE)` (`hasEsaid`, `hasEfiltered`, `hasEfound`).
- **Accepted now**: `{ a: number; b?: string }` into `{ a } | { b }` under `exactOptionalPropertyTypes`; `{ a: 0, c: s }` into a union whose `c` may hold `undefined`; the same of what a function of the program or `flat(1)` gives (`named` and `flatDepth` of `callback-built-list`, which run over Lean now; their refused rows build a marked key).
- **Lost**: `hasC` and its callers with a right answer (`hasCgiven`, `hasCmissing`, the control `optionalMissing`, which the suite excuses where both programs are refused); a loose value that a predicate narrows to such a union, and with `exactOptionalPropertyTypes` off that is any optional key.
- `node scripts/compare-outputs.mjs --base ef8f9cf9d` → `6 of 643 programs changed (outcome 6, TSIR 6, Lean 6); 3 new, 0 gone`: `nil-key-at-open-union` twice (`optionalOfMember` accepted, other words in the refusals), `callback-built-list` (the two above), and `unsound-programs`, its `outside` and `false-theorems` (the three functions lost, their control, new rows). No program of the corpus or of a library changes.
- `expected-failures.json` has no row of this task any more; seven new rows in `s03.ts`.
- **Mutants by hand**: each changed condition, all killed. One that lived was dead code and is removed; two got rows (`fieldOfUnknown`, `memberFiltered`, `memberFound`).
- Evidence: `npx tsc -p packages/tsconfig.json --noEmit` → exit 0. The two test files of the criterion, `nil-key-at-open-union`, `unsound-programs`, `false-theorems` and `unsound-programs-open-tasks`, over Lean → 435 passed. `callback-built-list` (front, and translate over Lean), `nil-key-at-open-union`, `hidden-arguments` → 366 passed. `record-tsir.mjs --all` → three recordings of the changed programs written.
- **Deviation**: the worktree was made before the claim commit.
- Deferred: `pnpm check` (§9.2). Red on the base and not from here: `front-hygiene`, `wider-record-literals`, `vitest-projects` (d); the train has the repairs.

### 2026-12-27T20:37Z · obj-O1 · answer to F1 of the review (a wrong value, introduced by this task)
- **Found by the reviewer**: `{ ...x, b: undefined }` with `x: T` is a `T` for the checker, so it claims the key like a cast does. `has(un<S>({ a: n }))` was `false` in Lean and is `true` in Node.
- **Rule**: a record built at an exact record type, where a source may write `undefined` at an optional field with no marker, claims that name (`claimBuilt` in `trustedKeys`). A build at records with no tag claims nothing: it is refused itself.
- **Found next to it, and older than this task**: one absence taken for the other. `un<S>({ a: n }).b === undefined` for `{ ...x, b: null }` was `true` in Lean and is `false` in Node; so was `(s as string | null) === null` for `s: string | undefined`, also in a field, a list and the result of a function. Now a flow of a value whose type admits `null` or `undefined` into a type that admits only the other is refused `TSL-E305`, at any depth. The left operand of `??` and `||` is not asked: its absences choose the other operand.
- **Lost**: a cast between `S | undefined` and `S | null`, right only where the value is there; a literal that writes the absence its type does not say.
- 14 rows refused in the front test (each under both settings of `exactOptionalPropertyTypes`), 8 that stay accepted, and three programs of the translate test that Node answers `true`.
- **Mutants by hand**: each changed condition, all killed by the front test (`f1 …` in the review's list: no built claims, open records too, by the declared table, no `null`, no `undefined`, at an option only, `unknown` asked too, at a predicate too, the left operand's absences, a left operand that is only absent).
- `node scripts/compare-outputs.mjs --base 3cc36c9f5` → 9 of 643 programs changed: the three fixtures of this task (new rows) and the wording of the reason in `nil-key-at-open-union` (3), `unsound-programs` (2) and `false-theorems`. No accepted program of another fixture, the corpus or a library is lost.
- That comparison ran before one line was put back (`record.exact` in `claimBuilt`, without which `nil-key-at-open-union` had other words). After it: `tsc` exit 0, the front test 109 passed. 1,419 tests of 14 files (the flow, exactness and nil tests of front, `unsound-programs`, `false-theorems`) passed before it. `record-tsir.mjs --check` over all recordings was stopped on the coordinator's hold and is still to run.

### 2026-12-27T21:00Z · obj-O6-rev-298 · review: F1 found at 3cc36c9f5, approved at 5745e093d
- **A key claimed without a cast, a predicate or a method parameter**: about 120 own programs under `exactOptionalPropertyTypes` (class fields, `Object.assign`, computed keys, overloads, mapped types, index signatures, `any`, hidden keys through a narrower type, a package, `strictFunctionTypes` off). One way was open, F1, the literal that spreads a type parameter; the rest are refused or agree with Node. With the repair, nine variants of F1 are refused or right.
- **One absence for the other**: 52 routes (`as` through a union, a type parameter, an optional field, a default, a result, a list, a tuple, a Map, a record, `satisfies`, `!`, a function type) asked nine ways with `===`, `!==`, `??` and `typeof`, and the presence of the key with `in`; ten calls each. On this head nothing admitted gives a wrong value: 605 of 720 answers agree, the other 115 are a declared fault of the model, at a `!` or a predicate that is not true. The same program on `main` (550dbc994 or later) gives 943 wrong answers of 4330.
- **What is refused too much**: 65 everyday functions that move between `null` and `undefined` with `??`, a test, a loop or a `switch` stay admitted, as on the base.
- **With the option off**: qadi (9 packages), awthaq (28), Bridger, one package of institute, the corpus and the libraries, at 3cc36c9f5: no declaration changes, with the option on or off. Few unions are of this kind: none in qadi or the corpus, 9 in tempo, 1 in zod, at most 4 in a package of awthaq, 38 in the largest program. Two large packages of institute with the option off were not finished. The second rule (5745e093d) was measured on four of these programs: no change.
- **Mutants**: 21 of 22 fail. The one that lives (`storedTypes`, a tuple read at a computed index) changes only the code of a refusal: `TSL-E500` answers there.
- **Not run by the review**: `record-tsir --check` over all recordings, a whole suite, `pnpm check`. The train runs the first two.

### 2026-12-28T10:47Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O6-rev-298 at 5745e093d, in the entry of 2026-12-27T21:00Z above. It lands with the second train of O1.
- Green on the train at c177c4872: Lean build, source-readers, 35 test files (1,226 tests); goldens, corpus, census and the digest of the corpus unchanged. The gate follows.
- What the review left to the train: all recordings were made again (`record-tsir --all`). No whole suite was run by hand; the gate runs its own.
