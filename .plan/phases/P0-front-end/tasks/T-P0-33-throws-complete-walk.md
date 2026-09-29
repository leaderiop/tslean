---
id: T-P0-33
title: "Thrown-type analysis walks every expression position (if conditions, assignment values, loops, iterables, discriminants)"
phase: P0
lane: front
status: claimed
owner: omp-front-33
claimed_at: 2026-09-29T12:47Z
size: M
priority: critical-path
depends_on: [T-P0-30]
human_gate: null
touches:
  - "packages/front/src/throws.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/fixtures/throws/**"
  - "packages/translate/src/funs.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-33 — Thrown-type analysis walks every expression position (if conditions, assignment values, loops, iterables, discriminants)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-30

## Goal

Make the thrown-type analysis (`packages/front/src/throws.ts`, `collectDirect`) walk EVERY expression position of a function body, so the typed `TsirFunction.throws` field, the catch policy (TSL-E239) and the single-thrown-type rule (TSL-E240) see calls and external calls in `if` conditions, assignment values, loop conditions, `for...of` iterables, `switch` discriminants and `try` bodies, not only in `expr` / `return` / `let` statements.

## Why (probed 2026-09-29 by the T-P0-30 reviewer)

`collectDirect` visits a statement's expressions only for `k: "expr" | "return" | "let"`; it descends into the nested blocks of `if`/`loop`/`forOf`/`try`/`switch` but never reads the `if` condition, the `assign` value, the loop condition, the iterable or the switch discriminant. Probes (scratch fixture, deleted):

- `const thrower2 = (x) => { if (x < 0) throw { code: 1 }; return true }`; `inCond = (x) => { if (thrower2(x)) return 1; return 0 }` -> `inCond.throws === null` (the same call in a `let` gives `throws = RecordCode`). `inAssign` (`r = thrower2(x) ? 1 : 2`) and `inLoop` (`while (thrower2(i))`) likewise.
- catch policy: `try { if (xs.find((z) => z > 0) !== undefined) { return 1 } return 2 } catch (e) { return 0 }` is extracted with `throws: null`; the identical call in a `const h = xs.find(..)` is refused TSL-E239. TSL-E240 (two distinct thrown types) is bypassed the same way.
- Not silent wrong meaning by itself: `effects.throws` (`packages/front/src/effects.ts`, walks every field) is complete, and the emitted Lean for `inCond` is `JsResult TslValue` and fails to elaborate against the callee's `JsResult Record_RecordCode` (loud). But the typed field is wrong, the catch policy is bypassable, and a consumer that trusts `throws === null` as "cannot throw" (DRT, SMT, ownership `params.ts` uses both fields) is misled. Measured by T-P0-30: completing the walk changes `throws: null` to unknown for 3 functions of `field-path-shape`, `label-lattice`, `security-label`, and one `simplify-policy` function back to null, i.e. merged generated signatures change.

## Deliverables

- `collectDirect` visits all expression positions (a generic walk over every field of every statement, as `walkLambdaBody` already does for lambda bodies) with a negative test per position (if condition, assignment value, loop condition, iterable, switch discriminant) asserting the typed `throws` and, for an external, the TSL-E239 refusal of a surrounding `try`.
- regenerated goldens/corpus; the census before/after (which declarations change `throws` and, through the translator's `throwers`, signature) recorded; any merged proof that mentions a changed signature is listed and re-proved or noted.

## Acceptance criteria

- [ ] each probe above is a test that fails on the old walk and passes on the new one
- [ ] the corpus census before/after is recorded, `lake build TsLeanCorpus TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [ ] `pnpm check` exits 0

## Pitfalls

- Do not merely widen `nestedBlocks`: the walk must cover statement KINDS added later; prefer the generic walk with an explicit allow-list test of statement kinds.
- The translator's `throwers` set and `effects.ts` must stay consistent with the new typed field (the emitted error type of a function depends on it, `packages/translate/src/funs.ts`).

## Out of scope

- The try/catch emission of a `return` inside a `try` body (T-P0-36).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-30 review)
- Evidence: probes above; the implementer's measurement (3 functions gain `unknown`, 1 returns to null) is in the T-P0-30 handoff entry.
