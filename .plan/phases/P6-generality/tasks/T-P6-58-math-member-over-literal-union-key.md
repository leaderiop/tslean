---
id: T-P6-58
title: "Computed `Math` member call over a literal-union key (`Math[method](value)` in tempo's `diffRound`)"
phase: P6
lane: front
status: review
owner: wf97-impl-T-P6-58
claimed_at: 2026-12-16T18:12:11Z
size: M
priority: normal
depends_on: [T-P6-23]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/math-computed-member.test.ts"
  - "packages/translate/test/math-computed-member.test.ts"
  - "packages/translate/test/fixtures/math-computed-member/**"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-005, ADR-EL-008]
evidence: []
ccr: CCR-EL-324
---

# T-P6-58 — Computed `Math` member call over a literal-union key

> **Status:** `review` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-23](T-P6-23-literal-union-keyed-record-access.md) (literal-union keyed record access)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15). The panel sized it S/M; filed as M.
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`Math[method](value)` with `method: "trunc" | "round" | "floor" | "ceil"` (tempo's `diffRound`, on `diffDays`'s path) lowers to a match over the key that calls each modelled `Math` row, recognised by origin (ADR-EL-005), never by callee text.

## Why

D-17: needed for D-13 §6 property 4 (`diffDays` rounds through `diffRound`); no task covers it.

## Read first

- `fixtures/generality/tempo@e80e7f2/src/diffRound.ts`; T-P6-23's handoff; the `Math` catalogue rows

## Acceptance criteria

- [x] Node-vs-Lean rows for each key over negative, half-way, NaN, ±0 and ±Infinity values — `pnpm vitest run packages/translate/test/math-computed-member.test.ts` → exit 0
- [x] a key type that is `string`, or that names a member without a modelled row, stays refused with its code
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `diffRound` also returns `r == 0 ? 0 : r` (loose equality, `-0` → `0`): measure whether that line is refused and name its code in the handoff; file a task if it lies on the D-13 §6 path.
- `Math.round` rounds half toward +∞ (`Math.round(-2.5) === -2`).

## Out of scope

- Any other computed member over a namespace object.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): The Math floor, ceil, trunc and round rows already exist in `es/math.ts` (verified). `Math[m](v)` over a literal union lowers in the front end to a `cond` chain of existing `Math.*` libCalls, the same way `**` lowers to `MATH_POW`. The globs `tsir/src/builtins/**` and `translate/src/**` and the mutation-catalogue fixture are dropped. If a new form turns out to be needed, that is a §6.3 amendment on main (`forms.ts` is a hub).

### 2026-12-16T18:57Z · wf97-impl-T-P6-58 · in-progress → review
- Claim: `df4152146` (hub `packages/front/src/lower/expr.ts` shared 2/2 with T-P6-62; CCR-EL-324 reserved). No touches amendment (the refused-side fixture lives under the listed `packages/translate/test/fixtures/math-computed-member/**`; the front test reads it from there).
- Did: `lowerMathKeyedCall` in `packages/front/src/lower/expr.ts`, called from `lowerCall` for a non-`new` callee with no origin. `Math[k](a…)`, `Math` the library's own global by symbol (`esGlobalName`, ADR-EL-005) and `k`'s checker type a union of string literals (`literalUnionMembers`, T-P6-23's) each naming a `Math` property (`builtinRefOfOrigin({ k: "lib", name: "es/Math#m" })`) whose row has a form admitting the call (`selectForm`, as the named-call path), lowers to `k === m₁ ? <libCall Math.m₁> : … : assumeCast(undefined)`: strict `eq` per member, arms in code-unit order, the arguments lowered once and evaluated in the arm that runs, the fallback a recorded TSL-S4 `cast` assumption (a model failure, as T-P6-23's match). No new TSIR form, no translator change, no new code. Every other computed `Math` call stays `TSL-E213` (its code before this task), with a located detail naming the reason: a `string` key, a number-literal member, a member outside the catalogue grammar, a member with no form (`random`, `sqrt`) or whose form does not admit the call (arity), an optional chain, a constant key (`Math["trunc"](x)`), a key expression that is not a plain read. A local named `Math`, `Math.nope(x)` and `new Math[k](x)` never reach it (tests).
- Spec: EL-COMP-016 revision 1.16 (`CallExpression` row) and `spec/README.md` 1.326, CCR-EL-324.
- Pitfall 1 (measured, probe `.tmp/probe` with `ts-lean extract --json`): `r == 0 ? 0 : r` is refused **`TSL-E200`** ("Loose equality is outside the verified subset: loose equality"). It lies on the D-13 §6 path (`diffDays` → `diffRound`, property 4), so it is filed as **T-P6-68** (plan commit `83bfbdc33`; T-P6-03b and T-P6-EXIT now depend on it). In the census tempo's `diffRound` moves from `TSL-E213` (callee does not resolve) to `TSL-E200`; the extracted counts are unchanged (it is still refused).
- Pitfall 2: half-way values are the model's opaque `frac` (EL-COMP-006 §2/§3.1: every rounding row fails `nonIntegral` on it), so the half-way rows (2.5, -2.5, 0.5, -0.5, -2.7 under each key, Node's answers recorded, `Math.round(-2.5) === -2` included) are model-FAILURE rows, never a value; `-0` folds to `int 0` (§2). The control test shows a frac row answering `3` is rejected.
- Acceptance:
  - `pnpm vitest run packages/translate/test/math-computed-member.test.ts` → exit 0, 3 passed (Node against the real Lean compiler: `rounded` and `diffRound` (spelled `===`) for trunc/round/floor/ceil over 3, -3, 0, -0, NaN, ±Infinity and the five half-way/fractional values; `extreme` (`Math.max`/`Math.min`); `signOrAbs`; `viaPredicate` with a lying predicate (`"abs"`, `"sign"`: Node answers, the model fails); control: 6 wrong answers rejected)
  - refusals: `npx vitest run packages/front/test/math-computed-member.test.ts` → exit 0, 12 passed (`byString`, `withRandom`, `withSqrt`, `noArgument`, `numericKey`, `oddKey`, `optionalCall`, `constantKey`, `keyedByCall` → `TSL-E213` with their details; `refusedKey` refused once by its own refusal; `undeclaredMember` keeps the old `TSL-E213` detail; `newKeyed` → `TSL-E205`; `shadowed` never this lowering)
  - `node scripts/tsl-census.mjs --corpus generality` (regenerated) then `--check` → exit 0 (byte-identical on rerun)
  - `pnpm check` exits 0: deferred to §9 step 5
- Pre-review gate (load 27-52 throughout): `npx vitest run packages/front` → exit 0, 163 files, 8789 passed; `npx vitest run packages/translate` → exit 0, 193 files, 3263 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 each for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh (no corpus or golden program holds a computed `Math` call: goldens unchanged).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 (ok); `node scripts/check-plan.mjs` → 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 0 (316 registered, 316 cited); `node scripts/check-lean-axioms.mjs TsLean` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-58` → 0 (12 paths, all inside touches on main).
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P6-62-record-class-literal-extra-members HEAD` → exit 0, no conflict, after rebasing onto main `bb4054381`).
- Implementer mutations (`mutation → killing test`; front = `packages/front/test/math-computed-member.test.ts`, translate = `packages/translate/test/math-computed-member.test.ts`):
  - M1 element-access guard removed → front (`undeclaredMember`: `Math.nope(x)` would be taken as a computed call)
  - M2 global-`Math` guard removed → front (`shadowed`)
  - M3 optional-chain refusal disabled → front (`optionalCall`)
  - M4 constant-key refusal disabled → front (`constantKey`)
  - M5 non-literal-union refusal disabled → front (`byString`)
  - M6 number-member refusal disabled → front (`numericKey`)
  - M7 unparsable-member refusal disabled → front (`oddKey`)
  - M8 no-form refusal disabled → front (`withRandom`, `withSqrt`, `noArgument`)
  - M9 not-plain-read refusal disabled → front (`keyedByCall`)
  - M10 arm test negated → front (3 tests) and translate (2 tests)
  - M11 fail-open fallback (last arm unguarded) → front (3 tests) and translate (3 tests: `viaPredicate("abs")`, control)
  - M14 `!isNew` removed from the hook → front (`newKeyed`)
  - M16 key-diagnostic return removed → front (`refusedKey`: a second refusal)
  - M17 the hook removed → front (8 tests)
  - Equivalent on every reachable input (survivors, justified): M12 arm sort removed: this checker (tsgo) already orders a string-literal union by value (`signOrAbs`, spelled `"sign" | "abs"`, gives `abs, sign` without the sort); the sort stays so the arm order never depends on a checker's union order (TSIR determinism). M13 `isDiagnostic(call)` return removed: `lowerOpaqueCall`'s only refusal (`libraryCallFlowRefusal`) relates arguments to the resolved signature's parameters, and an arm is built only after `selectForm` admitted the `Math` form, whose arguments are numbers (or a number list), which relate without refusal. M15 `origin === undefined` removed from the hook: `resolveOrigin` of an element-access callee on `Math` is always `undefined` (the checker gives a computed member, and the constant-key `Math["trunc"]`, no symbol: the `constantKey` case reaches this lowering's refusal), so the guard only keeps a future origin-resolved callee on the library path.
- Open: T-P6-68 (same-type loose equality) is what keeps `diffRound` refused. No Stryker run (§14: spool only).
