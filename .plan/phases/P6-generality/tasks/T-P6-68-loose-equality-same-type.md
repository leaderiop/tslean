---
id: T-P6-68
title: "Loose equality between two operands of one primitive type (`r == 0` with `r: number`) lowers as strict equality"
phase: P6
lane: front
status: review
owner: wf105-impl-T-P6-68
claimed_at: 2026-12-17T13:36:04Z
size: S
priority: normal
depends_on: [T-P6-58]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/loose-equality-same-type*.test.ts"
  - "packages/translate/test/loose-equality-same-type*.test.ts"
  - "packages/translate/test/fixtures/loose-equality-same-type*/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-329
---

# T-P6-68 — Loose equality between two operands of one primitive type lowers as strict equality

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-58](T-P6-58-math-member-over-literal-union-key.md) (computed `Math` member call over a literal-union key)
> **Filed by:** T-P6-58 (wf97-impl-T-P6-58), from its Pitfall: tempo's `diffRound` ends in `return r == 0 ? 0 : r`, refused `TSL-E200` (loose equality), and lies on the D-13 §6 path (property 4: `diffDays` rounds through `diffRound`).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`a == b` and `a != b`, where the checker types both operands as one primitive type (both `number`, number literals included; both `string`; both `boolean`), lower exactly as `a === b` and `a !== b`. Every other loose equality stays `TSL-E200`.

## Why

ECMA-262 §7.2.14 IsLooselyEqual, step 1: if `Type(x)` is `Type(y)`, return `IsStrictlyEqual(x, y)`. Over one primitive type the two operators are the same function, so no coercion runs. T-P6-58 admitted `Math[method](value)` in tempo's `diffRound` (`fixtures/generality/tempo@e80e7f2/src/diffRound.ts`), whose last line `r == 0 ? 0 : r` (with `r: number`) is now its only refusal (`TSL-E200` "Loose equality is outside the verified subset: loose equality", probe in T-P6-58's handoff). `diffDays`, `diffWeeks`, `diffHours`, `diffMinutes` and `diffSeconds` all call `diffRound`; `diffDays` is in tempo's registered core (D-13 §6 property 4).

## Read first

- `packages/front/src/lower/expr.ts`: the `TSL-E200` refusal in the binary lowering and how `===` lowers (`num` equality on numbers, `eq` otherwise)
- `spec/components/008-tsl-diagnostics.md` row `TSL-E200`; T-P6-58's handoff (the `diffRound` probe)

## Deliverables

- the same-type admission of `==` / `!=` in the binary lowering, the narrowed `TSL-E200` detail, tests (front and Node-vs-Lean), the regenerated generality census

## Instructions

1. Decide on the checker types of both operands (never on spelling): admit only when both map to the same primitive TSIR type (`num`, `str`, `bool`, literal types of one of them). A union, an option, `null`/`undefined`, `bigint` against `number`, an object or an `unknown` operand stays `TSL-E200` (§7.2.14 steps 2-14 coerce).
2. Lower the admitted operator exactly as its strict counterpart (one code path, so the Lean emission is unchanged).
3. Node-vs-Lean rows over NaN (`NaN == NaN` is `false`), `-0 == 0` (`true`), ±Infinity and strings, and tempo's `diffRound` (both lines) for every rounding key.

## Acceptance criteria

- [x] tempo's `diffRound` extracts (`ts-lean extract --project <tempo tsconfig>`, outcome `extracted`), and the Node-vs-Lean test of `packages/translate/test/loose-equality-same-type*.test.ts` exits 0
- [x] a loose equality whose operands differ in type, or include `null`/`undefined`, stays `TSL-E200` (front test)
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `x == null` (null or undefined) is a different construct (T-P0-37); it stays out of scope here.
- A literal-union operand (`"a" | "b"` against a string) is one primitive type (`string`), but a string enum against a string is not a TSIR primitive in every position: check the mapped types, not the checker's text.

## Out of scope

- Any coercing loose equality (mixed types, `null`, objects).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T15:10Z · wf105-impl-T-P6-68 · in-progress → review
- Did: claimed (plan commit 282668d8a, `hub packages/front/src/lower/expr.ts shared 1/2`, CCR-EL-329 reserved). `packages/front/src/lower/expr.ts`: `lowerBinary` admits `a == b` / `a != b` when `sameTypeLooseEquality` holds and then maps the operator to its strict counterpart, so the admitted form takes the one strict path (TSIR and Lean emission identical to `===` / `!==`); `loosePrimitiveOf` decides on the mapped checker type of each operand (`typeAt`, never spelling): `num` / `str` / `bool`, a literal as its primitive, a `ref` to an `enum` declaration (a literal union of strings, a string enum; the mapper refuses every other enum, `TSL-E114`) as `str`; anything else (a union of several primitives, option, `null`, `undefined`, `bigint`, object, `unknown`, a mapper refusal) is not admitted. The gate runs before the operands are lowered, so every refused form keeps `TSL-E200` first, with the narrowed detail `LOOSE_EQUALITY_REFUSAL`. Tests: `packages/front/test/loose-equality-same-type.test.ts` (8), `packages/translate/test/loose-equality-same-type.test.ts` (2: Node-vs-Lean rows and a control), fixtures `packages/translate/test/fixtures/loose-equality-same-type{,-refused}/`; the translate test is added to `SPAWNING_TESTS` (membership-only, §8). Spec: EL-COMP-008 rev 1.88 (`TSL-E200` row), EL-COMP-016 rev 1.17 (`BinaryExpression` row), `spec/README.md` rev 1.331 (CCR-EL-329). Generality census regenerated.
- Acceptance:
  - `pnpm ts-lean extract --project 'fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json' --out .tmp/tempo-tsir --json` → exit 1 (other tempo declarations refused, as on main); `v:src/diffRound.ts#diffRound extracted` (was `refused TSL-E200` on main)
  - `npx vitest run packages/translate/test/loose-equality-same-type.test.ts` → exit 0, 2 passed (every rounding key of tempo's `diffRound` as tempo writes it over 0, -0, ±3, NaN, ±Infinity; numbers incl. `NaN == NaN` false and `-0 == 0` true, ±Infinity; strings; booleans; a literal union of strings; a string enum; control rows rejected)
  - `npx vitest run packages/front/test/loose-equality-same-type.test.ts` → exit 0, 8 passed (the 11 refused cases stay `refused [TSL-E200]` with the narrowed detail: `number | string` either side, `number | undefined`, `== null`, `== undefined`, `unknown`, objects, `bigint` vs `bigint | number`, two bigints, a bigint literal, `"a" | 1` vs string, `number` vs `string` under `@ts-ignore`, `(a as any) == 1`)
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration (TSL-C3 12.95 % → 13.14 %, 68 → 69 of 525; tempo 13 → 14 values extracted; the only `TSL-E200` row of the corpus is gone)
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer / merge train)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0 (745 tasks valid, warnings only); `node scripts/check-plan.mjs --touches-diff T-P6-68` exit 0 (14 paths, all inside touches on main); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0; `npx vitest run tests/vitest-projects.test.ts packages/front/test/loose-equality-same-type.test.ts packages/translate/test/loose-equality-same-type.test.ts` exit 0 (17 passed).
- Pre-review gate: `npx vitest run packages/front` exit 0 (170 files, 8856 passed); `npx vitest run packages/translate` exit 0 (195 files, 3270 passed); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` exit 0 for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh (one per command).
- Tree: see the branch head; base 282668d8a (claim on main).
- Baseline-only: n/a (implementer runs no full check, §7)
- Hub: `hub packages/front/src/lower/expr.ts: clean` (no co-holder active at claim or now; local edit: two new functions, one constant, one branch in `lowerBinary`).
- Probes (implementer mutations, `mutation → killing test`, all in `packages/front/test/loose-equality-same-type.test.ts`): M1 gate always refuses → "every admitted declaration extracts" (+4); M2 gate always admits → "… is refused", "the refusal names …"; M3 literal branch dropped → "every admitted …", "two numbers …"; M4 `enum` ref not a string → "every admitted …", "a literal union of strings and a string enum …"; M6 `bool` dropped → "two strings and two booleans …"; M7 `!=` mapped to `===` → "two numbers … negated for `!=`" (+2); M8 operand-type equality dropped (any two primitives) → "… is refused" (`differentPrimitives`); M9 number literal read as string → "two numbers …", "diffRound …"; M10 any `ref` read as string → "… is refused" (`objects`); M11 string literal read as boolean → "two strings and two booleans …"; M12 a mapper refusal read as `num` → "… is refused" (`anyNum`). 11/11 killed, 0 survivors. An alias-following branch was removed after its mutant survived: the mapper inlines aliases of primitives and literals (probe: `type Zero = 0` maps to `lit 0`), so it was unreachable.
- Regenerated artifacts: `.reports/tsl/census/generality/{census.json,report.md}` changed (diffRound extracted; `retired.md` unchanged). TSIR goldens, Lean corpus and digest not touched (steps 72, 74 green: no corpus file uses a same-type `==`).
- Flakes: none.
- Evidence: the census diff above; commit on `tsl/T-P6-68-loose-equality-same-type`.
- Deviations: 1. The *Instructions* list literal types of `num`/`str`/`bool`; a literal union of strings and a string enum are also admitted as `string` (the *Pitfalls* name the literal union; both map to the mapper's `enum` declaration, which is string-valued only, since every other enum is `TSL-E114`), covered by Node-vs-Lean rows. A literal union of numbers maps to `num` and is admitted the same way. 2. The task text says the worktree existed; it did not (the task was `todo`), so this run claimed it fresh.
- Open: `packages/translate/test/fixtures/math-computed-member/input.ts` still says the original `r == 0` is `TSL-E200` (a comment outside this task's touches; harmless, now stale).
- Next: reviewer: §9 steps 1-5; the train runs the full gate.
