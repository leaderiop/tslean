---
id: T-P6-323
title: "A bigint literal, `const m: Map<K, V> = new Map()` and an unannotated `let x;` are refused as `any` (TSL-E100)"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-31T15:59Z
size: M
priority: normal
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/test/false-any.test.ts"
  - "packages/front/test/fixtures/false-any/**"
  - "packages/front/test/any-typed-boundaries.test.ts"
  - "packages/translate/test/false-any.test.ts"
  - "packages/translate/test/fixtures/false-any/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-790.md"
  - "packages/front/src/lower/expr/absentable.ts"
  - "packages/front/test/fixtures/any-typed-boundaries/**"
  - "packages/front/test/adapter-async.test.ts"
  - "packages/front/test/fixtures/adapter-async/**"
  - "packages/front/test/number-literal-unions.test.ts"
  - "packages/front/test/fixtures/number-literal-unions/**"
  - "packages/front/test/literal-or-record-union.test.ts"
  - "packages/front/test/primitive-or-record-union.test.ts"
  - "packages/front/test/fixtures/primitive-or-record-union/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/fixtures/construct-coverage/rows/expressions.ts"
  - "spec/components/016-construct-coverage.md"
  - "docs/unsupported-features.md"
  - "packages/translate/test/name-capture.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-790
---

# T-P6-323 — A bigint literal, `const m: Map<K, V> = new Map()` and an unannotated `let x;` are refused as `any` (TSL-E100)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A type is `any` only where the checker says the value really is.

## Why
`literalValue` forgets bigint (`naming.ts:543`). The `any` of `new Map()` comes from the default type arguments in the library file, while the place it is assigned to has the exact type. 24 refused declarations wait for this rule and 130 for it with others.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3 and 4.5 stage B
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/types/naming.ts`
- `packages/front/src/types/map-type.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. `return 1n`: a bigint literal has a literal type and a Lean value.
2. An expression whose own type is `any` from a library default takes the contextual type of its place, when TypeScript itself would infer it there; a written `any` is not touched.
3. `let x;` takes the control-flow type of each read.

## Acceptance criteria
- [x] the three forms extract and equal Node
- [x] `const m: Map<string, number> = JSON.parse(s)` is still refused
- [x] `npx vitest run packages/front/test/false-any.test.ts packages/translate/test/false-any.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lit.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-31T15:59Z · obj-O5 · todo → claimed
- Branch `tsl/T-P6-323`, on the head of T-P6-265, which changes the same type mapper.
- All three forms are still refused on the code of today (a probe of 37 functions). `touches` narrowed to what they need: `naming.ts` and `expr/lit.ts` are not among it.
- Arithmetic, `<` and `switch` on a `bigint` (TSL-E212, E235) are not of this task: only the literal is.

### 2026-12-31T16:24Z · obj-O5 · touches
- Four test files kept the refusal of a bigint literal or of `let y;`; their rows change with the rule. `absentable.ts`: `c ? null : new Map()` was refused as an index read (TSL-E246) with `noUncheckedIndexedAccess` on.

### 2026-12-31T17:14Z · obj-O5 · touches
- `primitive-or-record-union.test.ts` kept `1n | Opts` refused (TSL-E103); it is `bigint | Opts` now.

### 2026-12-31T18:08Z · obj-O5 · touches
- `lower-panic-sweep.ts` (shared with T-P6-327 and T-P6-265, local lines): the fixture of this task becomes a target.

### 2026-12-31T18:31Z · obj-O5 · touches
- The generality census: four declarations of std-semver and tempo are no longer refused as `any`.

### 2026-12-31T18:35Z · obj-O5 · touches
- The coverage samples `return 2n` and `a === 2n`, the row `BigIntLiteral` of spec 016 (one cell; T-P6-786 has another cell) and the page for users showed a bigint literal as refused (found by a868d9042a7000864; allowed by the coordinator).

### 2026-12-31T19:18Z · obj-O5 · touches
- The test of invented names read the tail of a hexadecimal numeral (`0xff`, which a bigint literal now gives) as a name; its tokenizer reads the numeral whole.

### 2026-12-31T19:18Z · obj-O5 · claimed → review
- Branch `tsl/T-P6-323-K`, on main b87e53c69, which has T-P6-265. The source of the packages has not changed since the reviewed cd0a0b482 (here 98e0d0cbd); after it come recordings, the generality census, the panic sweep, the coverage rows with spec 016 and the page for users, and `name-capture.test.ts`.
- **What holds now.** A bigint literal is a `bigint`. `new Map()` without type arguments is the map that its place takes. `let x;` has the type of its uses, and is `undefined` where it is read before its first assignment. `const m: Map<string, number> = JSON.parse(s)` is still refused.
- **Compared with Node:** 51 functions with 4 cases each gave the same value in Lean, with a control that differs; the reviewer's own programs gave no different value either. 21 mutants applied by hand are killed.
- **Still refused:** `let x;` whose one type is a record or a union without `undefined` (TSL-E508: no value to start from), unless a read before the first assignment adds `undefined`; `y ?? 50` before the first assignment (TSL-E512); a closure that runs before a later assignment (TSL-E302, TSL-E100); `-5n`, bigint arithmetic, `<` and `switch`. `new Map()` at a place that has no form is refused for the type of the place (TSL-E102, E103, E113), no longer as `any`.
- **Recordings changed, five:** 0b7d80fa (`instanceOf` only); 8fd784a0, d11f4466 and ef6eaf55 (TSL-E100 became the reason that remains); efbe1c4d (a condition is read as `array`, not `option`; the value is the same). Generality census: four declarations of std-semver and tempo are no longer refused as `any`; the translate and qadi censuses are unchanged.
- **Panic sweep:** `bigFee` was the only way to two lines of `async.ts`, by a return type without form. It has a form now, so the async function `noFees`, which returns `new Map()`, takes that part.
- **`name-capture.test.ts`:** red on the first long run. Its tokenizer read `0xff` as the name `xff`; the emitted Lean was right. It reads the numeral whole now, with a row that also keeps `xff`, `a0xff` and the `g` of `0xffg` as names.
- **Run on 578d34bb6, T-P6-265 before its landing** (main b87e53c69 differs from it in one line of `spec/CHANGES.md` and the plan, so nothing was run again after the last rebase): types; recordings `--check`; the three censuses `--check`; corpus Lean, goldens, verify, DRT; the static steps, guards, source readers, source rows, test lists and documents; the four panic files with construct coverage (589 tests); lean-scenarios (12 equal). These ran before the change of `name-capture.test.ts`. After it: `name-capture` (33), both `false-any` files and `source-rows-guard` (59), all green.
- **Run on the old base only** (c5a7ddc82, same package source of this task): the 541 files of the front and of what names these forms, part of them from recorded green runs. One was red, `name-capture`, repaired above. The unsound and the false-theorems suites passed there. `check-gate-readers --any` ran there too.
- `pnpm check` was not run (PROTOCOL §9.2).

### 2026-12-31T19:22Z · obj-O1 · review → done
- **Approved:** e19968320. The source of the packages is that of cd0a0b482, which I approved before (empty diff), and the first seven commits are unchanged by the rebase.
- **By me, on cd0a0b482, Node against the real Lean, up to 40 cases for each function, none different and none cut:**
  - 77 programs with `let x;`, `new Map()` and bigint literals: 39 functions equal with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` on, 38 with both off. The others are refused, or not run (mostly because a `bigint` goes in or out, which has no encoding).
  - Bigint literals within a function, with only numbers and texts at its edges: 13 programs equal, 4 refused for arithmetic. `1n | Opts` and its neighbours: 3 equal, 1 without a case that can be compared, 12 refused.
  - 29 places where `new Map()` can stand, with and without the commit that took the list of names away: the same 15 equal, 2 without a comparable case and 12 refused both times. 5 of the refused have another code.
- **By reading:** that commit can only turn "no answer" into a refusal, so it accepts nothing new. The row of spec 016 and the handoff agree with what my programs showed.
- **The commit that I had not seen (`name-capture.test.ts`):** right. A numeral is taken only where a token starts, so `a0xff` stays a name. Without its line two tests are red, the new row among them.
- **Run on this head:** `name-capture`, both `false-any` files, `primitive-or-record-union`, `adapter-async`: 5 files, 116 tests, green.
- **Not run by me:** recordings, censuses, corpus Lean, goldens, verify, DRT, the whole suites, and mutants of the source. The entry above says on which base each ran; the unsound and the false-theorems suites and the 541 files ran on the older base only. The gate decides on this one.
