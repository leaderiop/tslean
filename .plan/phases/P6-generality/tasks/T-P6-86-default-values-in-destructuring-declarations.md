---
id: T-P6-86
title: "A default value in a destructuring declaration is lowered: `const [, Y, M, D = d] = m`"
phase: P6
lane: front
status: done
owner: wf132-impl-T-P6-86
claimed_at: 2026-12-22T23:26Z
size: S
priority: critical-path
depends_on: [T-P6-60]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/destructuring-defaults.test.ts"
  - "packages/front/test/fixtures/destructuring-defaults/**"
  - "packages/translate/test/destructuring-defaults.test.ts"
  - "packages/translate/test/fixtures/destructuring-defaults/**"
  - "packages/front/src/lower/default-params.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-366
---

# T-P6-86 — default values in destructuring declarations

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
`const [a, b = e] = xs` and `const { k = e } = r` bind the read when it is not `undefined` and `e` otherwise, as ECMA-262 §14.3.3.3 does.

## Why
tempo's `fromISO` (`src/date.ts:14`) is refused `TSL-E230` at `D = "01"`, and `date()` calls it, so every core function is refused with it. T-P6-19 lowered patterns without defaults and T-P6-31 the defaults of parameters.

## Read first
- `packages/front/src/lower/stmt.ts` (the refusal "a default value in a destructuring"), `packages/front/src/lower/default-params.ts`; T-P6-19, T-P6-31, T-P6-45

## Instructions
1. The default is evaluated only when the read is `undefined`, in source order with the other names, and may read the names bound before it. `null` never selects it.
2. tempo has `noUncheckedIndexedAccess` off: the checker types `m[3]` as `string` although it can be `undefined` (an unmatched group, an index past the end). The read must be modelled as possibly `undefined`, otherwise the default would be dropped as dead. Test with the flag on and off.
3. `fromISO` also reads `m[8]` and binds a second pattern on `tz.match(…)!`: report what still refuses it.


## Acceptance criteria
- [x] `npx vitest run packages/front/test/destructuring-defaults.test.ts packages/translate/test/destructuring-defaults.test.ts` → exit 0: array and object patterns, a default with an effect or a throw (evaluated only when selected), order, flag on and off, Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Defaults in a `for…of` or `catch` pattern, and in module constants.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23 · wf132-impl-T-P6-86 · in-progress → review
- Did: `packages/front/src/lower/stmt.ts` lowers an element with a default in a `const`/`let` pattern (nested patterns and `for` initialisers included) to the default's selection over its read (`defaultedRead`). The read is typed from the model (`patternReadType`), never from the checker's type at the name, so the TSIR is the same with `noUncheckedIndexedAccess` on and off. A read that also admits `null` is held in a temp and tested `=== undefined`; one that is never `undefined` is bound as it is, its default still lowered so that a refused one refuses; one that is only ever `undefined` is the default. `selectDefault` is the one owner of the selection; `default-params.ts` (T-P6-31, T-P6-56) now calls it. No TSIR form, no diagnostic code.
- Found while probing, and closed: `const { v = 5 } = { v: x }` with `x: number | null` was emitted returning 5 for `null` (Node: `null`). The literal's own type is refused (`TSL-E123`), and the lowering then took its contextual type, which the checker infers from the pattern (`{ v?: number }`). `refusePatternTypedValue` refuses such a value with its own type's refusal, for an unannotated pattern and for an inner pattern's default.
- Refused, `TSL-E230` at the element: a default over a read typed `unknown` or `void`, over `null[]`, over a property its type does not declare or declares differently in the members of a union. A default inside a PARAMETER's pattern stays refused (the goal is declarations).
- **Instruction 3, what still refuses `fromISO`:** `TSL-E246` at `Y` (`src/date.ts:14:12`), a name WITHOUT a default bound to an index read with the flag off; then `M`, `const tz = m[8]` and `sign`, `oh`, `om` for the same reason. On a scratch copy with a default on each of those names the whole body is extracted and emitted, so nothing else in it is refused. T-P6-88 covers uses of a read, not names bound to one: filed **T-P6-90** (`depends_on` T-P6-86, T-P6-88; T-P6-03b and T-P6-EXIT wait on it). This task alone does not unblock T-P6-03b.
- tempo, D-13 §6 core, before → after (16 of 220 extracted, unchanged): `fromISO` `TSL-E230` → `TSL-E246`; `common.ts#offsetToSecs` `TSL-E230` → `TSL-E246` (`_`, line 370); unchanged: `date`, `monthDays`, `yearDays`, `addDay`, `monthEnd` `TSL-E217`; `sameDay`, `diffDays` `TSL-E230` (overloads, T-P6-85); `iso8601` `TSL-E246` (T-P6-88); `iso8601Match` `TSL-E244` (T-P6-87).
- Acceptance:
  - `npx vitest run packages/front/test/destructuring-defaults.test.ts packages/translate/test/destructuring-defaults.test.ts` (with `tests/vitest-projects.test.ts`) → exit 0, 41 passed. The Node-vs-Lean rows run on both flag settings, plus a negative control.
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0, byte-identical.
  - `node scripts/tsl-census.mjs --corpus generality`, then `--check` → exit 0. The group `TSL-E230 a default value in a destructuring declaration` (2, tempo) is gone; `TSL-E246` 7 → 9, the same two declarations; the other rows only change rank.
  - `npx vitest run packages/front` → exit 0, 192 files, 9118 passed (final tree).
  - `pnpm check` → deferred to §9 step 5.
- Gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-86`, `check-registries`, `check-links`, `check-ccr` → exit 0. `npx vitest run packages/translate` → exit 0, 214 files, 3373 passed. Check-steps `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `83`, `84`, `85`, `86-drt-mutation-fresh`, `88` → exit 0, one command each. Not run: `75-lake-corpus`, `76-lake-proofs` (the emitted corpus is byte-identical and no Lean file changed).
- Mutations (`mutation → killing test`), 27 of 27 killed on the final code by the front files, in `destructuring-defaults.test.ts` unless named:
  - parameter-site guard removed → `destructuring-parameters.test.ts` "elemDefault stays refused"
  - only-`undefined` read not replaced by the default; never-`undefined` guard removed; `null`-only option taken as selectable; missing tuple member not `undefined` → "a read that is never `undefined` is bound as it is"
  - `both` selected with `??` (at the call and in `selectDefault`); test negated; narrowed type always `T | null`; `null` element not `both` → "held once and tested against `undefined` alone"
  - array element not possibly `undefined`; index not advanced by an element with a default → "arrD lowers exactly as the hand-written reads"
  - `unknown` element / tuple member / field, option of `unknown` (two forms), `void`, `null` element, union members that differ → the `unknownD`, `unknownTupleD`, `unknownFieldD`, `voidD`, `onlyNullD`, `differD` rows
  - value's own-type check removed (declaration, inner default), its exemption widened to any array literal → `literalD`, `innerD`, `itemD`; exemption removed → "the read of an array element is possibly `undefined`"; annotation exemption or parentheses removed → "nested patterns, `let` patterns, …"
  - dead default's refusal dropped → `deadRefusedD`
  - Also killed by the Node-vs-Lean rows alone: `both` selected with `??`, the two arms swapped, the array default dropped as dead.
- Deviations: `touches` amended on `main` before editing (0eca1a91e): spec 008, `spec/README.md`, `default-params.ts`, `destructuring-declarations.test.ts` (its rows asserted the lifted refusal; the form-order rows now use a rest element), the translate fixtures, the generality census. The `SPAWNING_TESTS` entry is a membership-only change (§8). `packages/front/test/fixtures/destructuring-defaults/**` is not used: the front test's source is inline, as T-P6-19's is.
- Known limits, refused and located: a default over an index read of `(T | null)[]` is extracted, but the translator refuses that read (`TSL-E500`, as for the hand-written `xs[0]`); `{ l = [1] } = { l: [] }` (`TSL-E116`) and `{ v = 5, w = 6 } = { v: x }` (`TSL-E230`).
- CCR-EL-366 (EL-COMP-008 revision 1.99, `spec/README.md` 1.368). No hub held. baseline-only: not measured (no full check run by the implementer).
- Next: review. T-P6-90 after T-P6-88.

### 2026-12-23 · wf132-rev-T-P6-86 · review → review (verdict: approved (train))
- Diff: every path inside `touches` on `main` (`check-plan.mjs --touches-diff T-P6-86` → exit 0); tracker diff empty; no Out-of-scope form lowered (`for…of`, `catch`, module constants, a parameter's pattern stay refused). Deviations accepted: the amended touches are on `main`, the `SPAWNING_TESTS` hunk is membership-only, the unused front fixture directory is harmless.
- Acceptance, re-run: the two `destructuring-defaults` files → exit 0, 34 passed (the implementer's 41 includes `tests/vitest-projects.test.ts`); `gen-tsir-goldens --check`, `gen-corpus-lean --check` (and `gen-loop-examples --check`) → exit 0; `tsl-census --corpus generality --check` → exit 0; `npx vitest run packages/front` → exit 0. tempo re-extracted (220 / 16 / 113): the eleven outcomes listed above and `src/date.ts:14:12`, `src/common.ts:370:10` for `TSL-E246` are as reported.
- Probes (throwaway, removed):
  - about 60 functions, both flag settings, Node against the Lean compiler: widened defaults, two nils, dead defaults, defaults reading earlier names, nested, `let`, `for`, `try`, loops, closures, generic `id({ v: x })`, casts, `satisfies`. Every row that is emitted agrees with Node; the rest is refused and located.
  - `fromISO` with a default on its undefaulted names is extracted and emitted, and agrees with Node on 5 ISO strings (zone UTC): instruction 3's claim holds.
  - 14 patterns WITHOUT a default give the same outcomes with `main`'s `stmt.ts` / `default-params.ts` and with this branch's, so `refusePatternTypedValue` refuses nothing `main` accepted there.
- Mutations: 16 independent hand mutants (selection arms, nils, temp, index, key, union comparison, inner value check, parentheses, strict test, bound type, parameter call site), 16 of 16 killed: 15 by the destructuring files, the parameter one (`none: "both"` dropped at `default-params.ts`) by `null-undef.test.ts` and `null-and-undefined-option.test.ts`.
- Limits the implementer's list omits; sound refusals, neither caused by this diff:
  - `const [[a = 1] = [7]] = xs` over `number[][]` is extracted, then refused `TSL-E512` (`[7] → num[] has no conversion`). The translator refuses `const q: readonly number[] = p` with `p: readonly [7, 8]` on `main` the same way. Over an optional field (`{ r: [a = 1, b = 2] = [7, 8] }`) it is emitted and agrees with Node.
  - `const [[c = 3] = []] = xs` over `number[][]` is `TSL-E241`: typescript-go panics on `typeAt` of that `[]` (`checker.TypeData is *checker.TypeReference, not *checker.TupleType`), contained. Over an optional field it is lowered. Neither shape is on tempo's path; not filed, reported to the orchestrator.
- Rebased onto `main` `42657e44c` (T-P6-81, T-P6-84 merged). One conflict, `spec/README.md` (append-only): both entries kept, this task's is now revision 1.369 (the implementer's entry above says 1.368). R4: the generality census is reproduced (`--check` exit 0), no change.
- Pre-merge gate on the rebased tree, all exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `check-registries`, `check-links`, `check-ccr`, the three generators' `--check`, check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 86; the train-bounce guards, 8 files, 312 passed; `packages/front`, 193 files, 9124 passed; `packages/translate` destructuring and default-parameter files, 14 passed. Before the last rebase (base `9c1718773`): whole `packages/translate`, 214 files, 3373 passed, and whole `packages/tsir`, 39 files, 2126 passed; the commits since change only `packages/front/src/throws.ts`, a front test, spec and plan files.
- Not run: the full `pnpm check` (the train's, §9.1); its acceptance line stays unticked. baseline-only: not measured.

train: ready

### 2026-12-23T02:22Z · wf132-train-2 · review → done (merge train §9.1)
- full gate: train wf132-train-2, `TSL_CHECK_PROFILE=ci pnpm check` exit 0 on the stack top 98a05581c ("run-check: all steps passed"; Test Files 1 failed | 630 passed, Tests 3 failed | 17621 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`; baseline-only: yes). 1-minute load at start 9.07.
- Stack: T-P6-86, T-P6-87. Position 1 of 2, no conflict. R4 was applied on the top of the stack; the generality census is regenerated on T-P6-87's branch.
- `main` moved during a first full gate (42657e44c to a0533f674: T-TRK-49, which touches `packages/front`; that gate had also exited 0, on 2a4032bd2). The stack was rebased onto a0533f674 without conflict and the full gate above was run again on it (§9.1 step 6).
