---
id: T-P0-37
title: "`T | null | undefined` maps to a single `none`: `null` and `undefined` are conflated (silently wrong meaning)"
phase: P0
lane: front
status: done
owner: omp-front-37
claimed_at: 2026-09-29T13:36:46Z
size: M
priority: critical-path
depends_on: [T-P0-35]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/**"
  - "packages/translate/test/**"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/types.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-148
---

# T-P0-37 — `T | null | undefined` maps to a single `none`: `null` and `undefined` are conflated

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-35

## Goal

A parameter/field/local typed `T | null | undefined` (TSIR `option` with `none: "both"`) must not silently identify `null` with `undefined`. Either refuse it with a located diagnostic (preferred for v0) or model the two absent values distinctly.

## Why (probed 2026-09-29 by the T-P0-35 reviewer): SILENT WRONG MEANING

Extract + real Lean of `(a: number | null | undefined): boolean => a === undefined` emits `(a).isNone`, and `isNone none = true`; JS `null === undefined` is `false`, so a caller passing `null` gets the wrong answer. Likewise `(a: number|null|undefined, b: number|null|undefined) => a === b` emits `none, none => pure true` (JS: `null === undefined` false); the string and boolean options emit structural `==` with the same conflation. `a === null` on such a type emits `a == ()` (does not elaborate: loud, T-P0-36 class). Pre-existing (T-P0-35 does not change it), not in the corpus census.

## Deliverables

- front: decide from the type mapper's `none` field; every `option` whose `none` is `"both"` is refused (new code in the `TSL-E1xx` block, spec 008 row + CCR reserved at claim) unless the corpus census shows it is used (then model it, and record why); tests for parameter, return, field and local positions; census before/after.
- If refused: the message says to use `T | undefined` or `T | null`.

## Acceptance criteria

- [x] the two probes above are refused (front-end test, fails before) and the corpus census is unchanged or every change is listed with its reason
- [x] `pnpm check` exits 0

## Out of scope

- `T | undefined` and `T | null` alone (already exact).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-35 review)
- Evidence: scratch fixture (deleted) `isUndef`/`isNull`/`bothOpt`/`strBoth`, emitted Lean and `#eval`.

### 2026-09-29 · omp-front-37 · in-progress → review
- Decision: **(a) refuse** `T | null | undefined` with the new `TSL-E123` (CCR-EL-148). Spec 009/016 already say "one-sided undefined/null → option": `none` names WHICH absent value the option carries, the Lean `Option` has one `none`, and a three-way sum would need a facade type (and `JsNum`-style equality/`??`/`?.` semantics for it) that does not exist; identifying the two is unsound (`null === undefined` is false, ECMA-262 §7.2.14). Census: no `"none": "both"` in any golden (only the schema sample), no E123 in the qadi census, no corpus/qadi source spells the union, so nothing is over-refused.
- Refused by TSL-E123 (all tested, `packages/front/test/null-undef.test.ts`): parameter, return, local, record field, array element, named alias, optional parameter `a?: T | null`, optional field `x?: T | null` (mapper used to strip `null` with `getNonNullableType`, so the field flag + one `none` conflated a missing key with `null`), and every expression the checker types that way (`Map<K, T|null>.get`, `(T|null)[]` index, `r?.f` over a nullable field, `??`/`typeof` operand). `T | null`, `T | undefined`, `void | undefined` keep working.
- Exactness of the single-absent forms (translate, `packages/translate/src/expr.ts`): comparison with `null`/`undefined` is `isNone` only for the option's own absent value, statically `false` for the other (`(a: number | null) => a === undefined` is `false`; `=== null` on `T | null` is `isNone` where it emitted `a == ()`, which did not elaborate); a value of a never-nullish type compares statically false; two options of different absent kind (`number | null` vs `number | undefined`) are unequal when both absent (was `none, none => true`); `typeof x === "undefined"|"object"|…` is decided by the absent kind and payload tag (it emitted `TsLean.Value.typeofEq`, which does not exist in the library: loud for every `typeof`, now exact wherever the type fixes the tag). `leanType`/eq/typeof throw an internal error on a hand-built `both`.
- Extra, same change: a parameter with a default value (`(a: T = d)`, function, lambda, generator) is refused `TSL-E230`. The initializer was dropped, so `f(undefined)` (default selected in JS) reached the model as a value, `null` for a `T | null` parameter (silent), and `f()` did not elaborate. No corpus/golden declaration used one.
- Acceptance: `pnpm vitest run packages/front/test/null-undef.test.ts` failed 23/23 on the pre-change `types.ts`, 23/23 pass now; `packages/translate/test/null-undef.test.ts` 5 pass (108 real-Lean `#guard`s generated from Node output on the fixture, three negative controls that the conflating answers are rejected). `pnpm check` exit 0 (load average 11 at start, log `scratchpad/check37-a1.log`): 119 files / 1062 tests. Generators `--check` twice: 48 goldens, 97 corpus files byte-identical; source maps round-trip 47 modules; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; `lake build TsLeanCorpus TsLeanProofs` ok; `check-lean-axioms` TsLean 1061 / TsLeanCorpus 1788 / TsLeanProofs 432 declarations clean; spec `check-registries`, `check-links`, `check-ccr` exit 0.
- Status changes: none. The regenerated goldens, `lean/TsLeanCorpus/**`, source maps and `proof/**` are byte-identical to main, so no theorem statement or `#print axioms` output can differ (empty `git diff main -- lean proof fixtures`).
- Open: `T | null` inside `Map`/array element positions is refused only because its READ types include `undefined` (both); a `Map<K, T | null>` whose values are never read stays extractable. Loose-equality `x == null` stays refused (TSL-E200).

### 2026-09-29T16:45Z · omp-reviewer · review → done (merged ff-only)
- Re-run: `pnpm check` exit 0 twice (4m04s at load 28-44 from unrelated processes; 2m36s at load ~6 after the reviewer fix); generators `--check` x2 (48 goldens, 97 corpus files, grids) byte-identical, `git diff main -- lean proof fixtures` empty; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` ok; `check-lean-axioms` TsLean 1061 / TsLeanCorpus 1788 / TsLeanProofs 432 clean; check-registries/links/ccr/dod-table/check-plan exit 0; `pnpm tsc -p packages/tsconfig.json` clean; per-module 47/47. CCR-EL-148 registered once (README 1.150, cited in 005/008/009/016); no task-id collision.
- Verified: the 108 `#guard`s against a FRESH Node run (independent harness `scratchpad/rev/nodecheck37.mjs` mapping each Lean argument to the JS value of the parameter's absent kind): 108/108 agree; perturbing `recOptNull ... := false` to `true` makes the Lean compile fail (guards live). No over-refusal: `fixtures/golden/tsir/manifest.json`, goldens, corpus and source maps unchanged; the only `| null` optional fields in `fixtures/` are in the third-party zod generality corpus (`precision?: number | null`, now correctly refused). E230 for defaults: no corpus function uses one; class methods with defaults are refused as classes anyway.
- Adversarial probes (fixture deleted, probes kept as regression cases): `unknown`/`any` refused (E100/E101); `a?.b` with `b: T | null` refused (E123), `a?.b` over a non-nullable `b` exact; `??` on `T | null` exact; destructuring (defaults included) refused wholesale (E230); `Map<K, T | null>.get`, `(T | null)[]` index/find/pop refused; `void | undefined` unchanged, `T | void` E103.
- FINDING FIXED BY THE REVIEWER (silent wrong meaning, in scope of the claim "generics instantiated with null|undefined"): a type parameter bound to an absent-able type reaches `mapUnion` as a nested option the checker never shows, so E123 did not fire: `idU = <T>(x: T | undefined) => x === undefined; idU<number | null>(null)` extracted as `Option (Option JsNum)` with the argument `null` passed as the OUTER `none` and returned true (JS: false); same for `idU<null>(null)`, `idN<number | undefined>(undefined)` (`T | null`), and `void | null` (`void` is `undefined`; `x === undefined` answered statically false). `absentKinds` in `packages/front/src/types.ts`: a `T | <absent>` union whose payload already admits the OTHER absent kind is refused TSL-E123 (same-kind nests such as `T = number | undefined` under `| undefined` and `void | undefined` stay exact). Tests: `packages/front/test/null-undef.test.ts` (new case fails on the pre-fix `types.ts`, passes now) over new fixture functions `nestU/callNestU/callNestUNull/nestN/callNestN/voidNull/voidNullRet` and controls `nestOk/callNestOk/callNestOkUndef`; spec 008 row/paragraph and the README 1.150 narrative updated. Not reachable, left as is: an optional field `x?: T` with `T = number | null` (generic interfaces/intersections refuse earlier: E122/E108).
- Open: none.
